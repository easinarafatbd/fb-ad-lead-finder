// The public "Bangladesh Live Ad Map" (map.specter.monster). It never reads the database on a visitor's request:
// a snapshot is built here every 15 minutes with only the fields that may go out, and visitors get that.
//
//   GET  /api/map/teaser          anyone      counts, districts, categories, a coarse heat grid, a feed without names
//   GET  /api/map/data            signed in   every placed business: name, category, place, ads — no contacts
//   GET  /api/map/business/:i     signed in   one business; phone / email MASKED until it is opened with a credit
//                                             (or on a plan with names) — then all of it, real contacts included
//   POST /api/map/remove          anyone      "remove my business from the map" request
//
// Masking happens here, on the server: the page can't "un-blur" what it never received.
// Free credits (100 in all): 20 on the first visit, +10 connect Facebook, +10 connect LinkedIn (mapConnect.js),
// +60 for one post about the map on social media.
import express from 'express';
import { col, httpError, log } from '../db.js';
import { AREAS, DISTRICTS, DIVISIONS, accuracyOf, spreadOf } from './locate.js';
import { placeOnLand } from './land.js';
import { searchPlaces } from './placeSearch.js';
import { fillGeo } from './marketMap.js';
import { SIZES, cardPng, distSlug, posterPng } from './card.js';
import { accountOf } from '../billing.js';
import { CONNECT_BONUS, connectReady } from './mapConnect.js';

const DAY = 86400e3;
const EPOCH = Date.UTC(2025, 0, 1);
const SNAPSHOT_MS = 15 * 60 * 1000;
const TOP_CATS = 300; // the map colours every category by its family (mapsite lib/util.js), so the long tail is kept
const FEED = 30;

// ---------- masking (exported for the tests)
const digits = (s) => String(s || '').replace(/\D/g, '');
/** "+8801712345678" → "+880 17•• ••• •••" — the operator shows, the number does not. */
export function maskPhone(p) {
  const d = digits(p);
  if (d.length < 8) return '';
  const cc = d.startsWith('880') ? '880' : d.slice(0, Math.max(1, d.length - 10));
  const rest = d.slice(cc.length).replace(/^0/, '');
  return `+${cc} ${rest.slice(0, 2)}•• ••• •••`;
}
/** "hello@shop.com" → "h••••@s•••.com" */
export function maskEmail(e) {
  const m = String(e || '').toLowerCase().match(/^([^@\s]+)@([^@\s.]+)\.([^@\s]+)$/);
  if (!m) return '';
  return `${m[1][0]}••••@${m[2][0]}•••.${m[3]}`;
}
/** "https://www.shop-bd.com/x" → "s•••••.com" */
export function maskSite(u) {
  try {
    const h = new URL(/^https?:/i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, '');
    const dot = h.lastIndexOf('.');
    return dot > 0 ? `${h[0]}•••••${h.slice(dot)}` : '';
  } catch {
    return '';
  }
}
// opportunity signals — what a business may need (bits on top of the contact bits 1–16)
export const SIG = {
  noWebsite: 32, messenger: 64, whatsappOrders: 128, wordpress: 256, shopify: 512, video: 1024, imageOnly: 2048, discount: 4096, cod: 8192, longRunning: 16384, newThisWeek: 32768,
};
function signalsOf(p, now) {
  const via = p.orderVia || [];
  const fmt = p.adFormats || [];
  const offers = p.ins?.offers || [];
  const first = /^\d{4}-\d{2}-\d{2}/.test(p.firstAdDate || '') ? Date.parse(p.firstAdDate) : NaN;
  let f = 0;
  if (p.siteType === 'Facebook only' || p.siteType === 'WhatsApp only') f += SIG.noWebsite;
  if (via.includes('Messenger')) f += SIG.messenger;
  if (via.includes('WhatsApp')) f += SIG.whatsappOrders;
  if (/woocommerce|wordpress/i.test(p.sitePlatform || '')) f += SIG.wordpress;
  if (/shopify/i.test(p.sitePlatform || '')) f += SIG.shopify;
  if (fmt.includes('Video')) f += SIG.video;
  else if (fmt.length) f += SIG.imageOnly;
  if (offers.includes('Discount') || offers.includes('Buy 1 get 1')) f += SIG.discount;
  if (offers.includes('Cash on delivery')) f += SIG.cod;
  if (Number.isFinite(first) && now - first > 180 * DAY) f += SIG.longRunning;
  if (p.createdAt && now - new Date(p.createdAt).getTime() < 7 * DAY) f += SIG.newThisWeek;
  return f;
}
/** "Rupkotha Fashion House" + its id → "rupkotha-fashion-house-k3x9p" (stable, unique, URL-safe) */
export function slugOf(name, pageId) {
  let h = 2166136261;
  for (const ch of String(pageId)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const tag = (h >>> 0).toString(36).slice(0, 5);
  const base = String(name || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  return `${base || 'business'}-${tag}`;
}

/** "Rupkotha Fashion House" → "R•••••••••••" — the shape of a name, not the name (plans without names on the map) */
export const maskName = (n) => `${String(n || '?').trim()[0] || '?'}${'•'.repeat(Math.min(12, Math.max(4, String(n || '').length - 1)))}`;
/** "16M" / "8.7K" / "445" followers → a number (0 when not known). */
export const followersOf = (f) => {
  const m = String(f || '').trim().match(/^([\d.]+)\s*([KkMm]?)/);
  if (!m) return 0;
  return Math.round(Number(m[1]) * ({ k: 1e3, m: 1e6 }[m[2].toLowerCase()] || 1));
};
/** Spelling-blind form of a name for the exact-name search. */
const flat = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '');
const canSeeNames = async (req) => (await accountOf(req.user.workspaceId)).perks?.mapNames === true;

const short = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const placeName = (g) => (g.area != null && AREAS[g.area] ? `${AREAS[g.area].en}, ${DISTRICTS[g.dist].en}` : DISTRICTS[g.dist].en);

// ---------- the snapshot
async function build() {
  const t0 = Date.now();
  await fillGeo(); // Pages read since the last snapshot get their location first
  const pages = await col('pages')
    .find(
      { 'geo.dist': { $exists: true }, mapHidden: { $ne: true }, pageName: { $nin: [null, ''] } },
      { projection: { pageId: 1, pageName: 1, geo: 1, category: 1, adCategory: 1, adCount: 1, createdAt: 1, lastSeenAt: 1, firstAdDate: 1, phones: 1, whatsapp: 1, emails: 1, website: 1, siteType: 1, sitePlatform: 1, orderVia: 1, adFormats: 1, 'ins.offers': 1, adStatus: 1, adCheckedAt: 1, followers: 1 } },
    )
    .toArray();
  const now = Date.now();
  const catOf = (p) => (p.category || p.adCategory || '').trim() || 'Other';
  const count = new Map();
  for (const p of pages) count.set(catOf(p), (count.get(catOf(p)) || 0) + 1);
  const categories = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, TOP_CATS).map(([c]) => c);
  const catIdx = new Map(categories.map((c, i) => [c, i]));
  categories.push('Other');
  // biggest advertisers first: they are drawn on top and listed first
  pages.sort((a, b) => (b.adCount || 0) - (a.adCount || 0));

  // acc: how exact the spot is — 0 a neighbourhood / landmark / road, 1 an area or town, 2 only the district named
  const cols = { name: [], cat: [], lng: [], lat: [], dist: [], area: [], ads: [], since: [], flags: [], acc: [] };
  const ids = [];
  const distPages = new Array(DISTRICTS.length).fill(0);
  const distAds = new Array(DISTRICTS.length).fill(0);
  const catPages = new Array(categories.length).fill(0);
  const grid = new Map();
  let ads = 0;
  let active = 0;
  let reachable = 0;
  // new advertisers per week (the last 26 weeks) and per district this week — counts only. The weeks are rolling
  // 7-day windows ending now (never calendar weeks: a calendar week that started yesterday shows almost nothing)
  const WEEKS = 26;
  const weeks = new Array(WEEKS).fill(0);
  let new30 = 0;
  const distNew = new Array(DISTRICTS.length).fill(0);
  const distNew30 = new Array(DISTRICTS.length).fill(0);
  // counts for the opportunity cards and the market charts
  const sigCount = Object.fromEntries(Object.keys(SIG).map((k) => [k, 0]));
  const distSig = DISTRICTS.map(() => Object.fromEntries(Object.keys(SIG).map((k) => [k, 0])));
  const distAreas = DISTRICTS.map(() => new Map());
  const tally = { offers: new Map(), formats: new Map(), orderVia: new Map() };
  const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  // ranks: pages come biggest advertisers first, so counting in order gives each one's rank
  const biz = { slug: [], rd: [], rcd: [], fol: [] };
  const seenDist = new Array(DISTRICTS.length).fill(0);
  const seenCatDist = new Map();
  for (const p of pages) {
    const g = p.geo;
    const [plng, plat] = placeOnLand(p.pageId, g.lng, g.lat, spreadOf(g)); // always on land, never in a river
    const lng = Math.round(plng * 1e4) / 1e4;
    const lat = Math.round(plat * 1e4) / 1e4;
    const c = catIdx.get(catOf(p)) ?? categories.length - 1;
    // running ads now: what the last ad check said (adCheck.js); a page never checked: ads collected in the last 14 days
    const isActive = p.adCheckedAt ? p.adStatus === 'live' : p.lastSeenAt && now - new Date(p.lastSeenAt).getTime() < 14 * DAY;
    const first = /^\d{4}-\d{2}-\d{2}/.test(p.firstAdDate || '') ? Date.parse(p.firstAdDate) : NaN;
    ids.push(p.pageId);
    cols.name.push(short(p.pageName, 70));
    cols.cat.push(c);
    cols.lng.push(lng);
    cols.lat.push(lat);
    cols.dist.push(g.dist);
    cols.area.push(g.area ?? -1);
    cols.acc.push(accuracyOf(g));
    cols.ads.push(Math.max(1, Number(p.adCount) || 1));
    cols.since.push(Number.isFinite(first) ? Math.max(0, Math.floor((first - EPOCH) / DAY)) : -1);
    // 1 phone, 2 WhatsApp, 4 email, 8 website, 16 ads running now — only "has one", never the value
    const sig = signalsOf(p, now);
    cols.flags.push((p.phones?.length ? 1 : 0) + (p.whatsapp?.length ? 2 : 0) + (p.emails?.length ? 4 : 0) + (p.website ? 8 : 0) + (isActive ? 16 : 0) + sig);
    for (const [k, bit] of Object.entries(SIG)) if (sig & bit) {
      sigCount[k]++;
      distSig[g.dist][k]++;
    }
    if (g.area != null && AREAS[g.area]) distAreas[g.dist].set(AREAS[g.area].en, (distAreas[g.dist].get(AREAS[g.area].en) || 0) + 1);
    for (const o of p.ins?.offers || []) bump(tally.offers, o);
    for (const f of p.adFormats || []) bump(tally.formats, f);
    for (const v of p.orderVia || []) bump(tally.orderVia, v);
    biz.slug.push(slugOf(p.pageName, p.pageId));
    biz.fol.push(followersOf(p.followers));
    biz.rd.push(++seenDist[g.dist]);
    const cd = `${g.dist}:${c}`;
    seenCatDist.set(cd, (seenCatDist.get(cd) || 0) + 1);
    biz.rcd.push(seenCatDist.get(cd));
    distPages[g.dist]++;
    distAds[g.dist] += Math.max(1, Number(p.adCount) || 1);
    catPages[c]++;
    ads += Math.max(1, Number(p.adCount) || 1);
    if (isActive) active++;
    if (p.phones?.length || p.whatsapp?.length || p.emails?.length) reachable++;
    if (p.createdAt) {
      const created = new Date(p.createdAt).getTime();
      const w = Math.floor((now - created) / (7 * DAY));
      if (w >= 0 && w < WEEKS) weeks[WEEKS - 1 - w]++;
      if (now - created < 30 * DAY) {
        new30++;
        distNew30[g.dist]++;
      }
      if (now - created < 7 * DAY) distNew[g.dist]++;
    }
    // a coarse ~2 km grid for the landing page's glow: where, never who
    const k = `${Math.round(lng * 50) / 50},${Math.round(lat * 50) / 50}`;
    grid.set(k, (grid.get(k) || 0) + 1);
  }

  // the feed: newest Pages, category and place only
  const feed = [...pages]
    .filter((p) => p.createdAt)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, FEED)
    // the spot is the area's centre (never the Page's own dot), so a feed item can't be matched to a business
    .map((p) => {
      const c = p.geo.area != null && AREAS[p.geo.area] ? AREAS[p.geo.area] : DISTRICTS[p.geo.dist];
      return { cat: catOf(p), place: placeName(p.geo), lng: Math.round(c.lng * 100) / 100, lat: Math.round(c.lat * 100) / 100, at: new Date(p.createdAt).toISOString(), ads: Math.max(1, Number(p.adCount) || 1) };
    });
  // each district's three biggest categories
  const dc = DISTRICTS.map(() => new Map());
  for (let i = 0; i < cols.cat.length; i++) dc[cols.dist[i]].set(cols.cat[i], (dc[cols.dist[i]].get(cols.cat[i]) || 0) + 1);
  const topCats = dc.map((m) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([c, n]) => [categories[c], n]));

  const teaser = {
    builtAt: new Date().toISOString(),
    totals: { businesses: pages.length, ads, active, reachable, districts: distPages.filter(Boolean).length, newThisWeek: weeks[WEEKS - 1], new30 },
    weeks,
    divisions: DIVISIONS.map((d) => ({ en: d.en, bn: d.bn })),
    districts: DISTRICTS.map((d, i) => ({ en: d.en, bn: d.bn, div: d.div, lat: d.lat, lng: d.lng, pages: distPages[i], ads: distAds[i], new7: distNew[i], new30: distNew30[i], top: topCats[i], sig: distSig[i], areas: [...distAreas[i].entries()].sort((a, b) => b[1] - a[1]).slice(0, 6) })),
    categories: categories.map((name, i) => ({ name, pages: catPages[i] })),
    grid: [...grid.entries()].map(([k, n]) => [...k.split(',').map(Number), n]),
    feed,
    signals: sigCount,
    market: Object.fromEntries(Object.entries(tally).map(([k, m]) => [k, [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)])),
  };
  biz.distTotal = distPages;
  biz.catDistTotal = Object.fromEntries(seenCatDist);
  const data = {
    builtAt: teaser.builtAt,
    epoch: EPOCH,
    categories,
    districts: teaser.districts.map(({ en, bn, lat, lng }) => ({ en, bn, lat, lng })),
    areas: AREAS.map((a) => a.en),
    points: cols,
  };
  const doc = { teaser: JSON.stringify(teaser), data: JSON.stringify(data), ids: JSON.stringify(ids), biz: JSON.stringify(biz), at: new Date() };
  await col('mapcache').updateOne({ _id: 'public' }, { $set: doc }, { upsert: true });
  log('info', `Public map: ${pages.length} businesses in the snapshot (${Date.now() - t0} ms)`).catch(() => {});
  return doc;
}

// every web process keeps the parsed snapshot in memory and checks for a newer one at most once a minute
let mem = null;
let checkedAt = 0;
let building = null;
async function snapshot() {
  if (mem && Date.now() - checkedAt < 60e3) return mem;
  checkedAt = Date.now();
  const c = await col('mapcache').findOne({ _id: 'public' }, { projection: { at: 1 } });
  if (!c) {
    building ||= build().finally(() => (building = null));
    await building;
  } else if (Date.now() - c.at.getTime() > SNAPSHOT_MS) {
    building ||= build().finally(() => (building = null));
    building.catch((e) => log('warn', `Public map: ${e.message}`));
  }
  const at = (await col('mapcache').findOne({ _id: 'public' }, { projection: { at: 1 } }))?.at?.getTime();
  if (!mem || mem.at !== at) {
    const d = await col('mapcache').findOne({ _id: 'public' });
    const b = d.biz ? JSON.parse(d.biz) : { slug: [], rd: [], rcd: [], distTotal: [], catDistTotal: {} };
    const data = JSON.parse(d.data);
    mem = {
      at: d.at.getTime(), teaser: d.teaser, teaserObj: JSON.parse(d.teaser), data: d.data, ids: JSON.parse(d.ids), biz: b, points: data.points, categories: data.categories,
      bySlug: new Map(b.slug.map((x, i) => [x, i])), flat: data.points.name.map(flat),
      ...brandsOf(b.fol || [], data.points.name.length),
      // the same data with every name masked, for accounts whose plan has no names on the map
      // free accounts: names masked, and the opportunity signals taken out of every business (they are a plan
      // feature) — only how many businesses have each one (rounded on the page) stays, so they know what a plan adds
      dataLocked: JSON.stringify({
        ...data,
        locked: true,
        sigTotals: Object.fromEntries(Object.values(SIG).map((bit) => [bit, data.points.flags.reduce((n, f) => n + (f & bit ? 1 : 0), 0)])),
        points: { ...data.points, name: data.points.name.map(maskName), flags: data.points.flags.map((f) => f & 31) },
      }),
    };
  }
  return mem;
}

// ---------- a small per-user / per-IP limit (each web process counts its own)
const hits = new Map();
// the visitor's own address: traffic reaches the server only through the Cloudflare tunnel (the port listens on
// 127.0.0.1 only), which puts it in cf-connecting-ip — without it every visitor would share one limit
const ipOf = (req) => String(req.get('cf-connecting-ip') || req.ip || '').slice(0, 60);
function limit(key, max, windowMs) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || now - h.start > windowMs) {
    hits.set(key, { start: now, n: 1 });
    if (hits.size > 50000) hits.clear();
    return;
  }
  if (++h.n > max) throw httpError(429, 'Too many requests — please slow down and try again in a few minutes.');
}

const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).then((out) => out !== undefined && !res.headersSent && res.json(out)).catch(next);
const sendJson = (res, text, cache) => {
  res.setHeader('Cache-Control', cache);
  res.type('application/json').send(text);
};

/** Anyone: mounted before the login checks. */
export const publicMapRoutes = express.Router();
publicMapRoutes.get('/map/teaser', ah(async (req, res) => {
  limit(`teaser:${ipOf(req)}`, 300, 10 * 60e3);
  sendJson(res, (await snapshot()).teaser, 'public, max-age=120');
}));
publicMapRoutes.post('/map/remove', ah(async (req) => {
  limit(`remove:${ipOf(req)}`, 5, 60 * 60e3);
  const pageUrl = short(req.body?.pageUrl, 300);
  const email = short(req.body?.email, 200);
  if (!/facebook\.com\//i.test(pageUrl) && !/^\d{6,}$/.test(pageUrl)) throw httpError(400, 'Paste the link of your Facebook Page');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw httpError(400, 'Enter your email so we can confirm');
  await col('mapremovals').insertOne({ pageUrl, email, reason: short(req.body?.reason, 500), at: new Date(), status: 'new' });
  await log('info', `Map removal request: ${pageUrl}`);
  return { ok: true };
}));

/** One business, as anyone may see it (only what its own public ads show; no contacts). */
export async function profileBySlug(slug) {
  const s = await snapshot();
  const i = s.bySlug.get(String(slug));
  if (i == null) return null;
  const p = s.points;
  const dist = p.dist[i];
  const cat = p.cat[i];
  const n = p.name.length;
  return {
    i,
    slug: s.biz.slug[i],
    pageId: s.ids[i],
    name: p.name[i],
    category: s.categories[cat],
    place: (p.area[i] >= 0 ? `${AREAS[p.area[i]].en}, ` : '') + DISTRICTS[dist].en,
    district: DISTRICTS[dist].en,
    lng: p.lng[i],
    lat: p.lat[i],
    ads: p.ads[i],
    since: p.since[i] >= 0 ? new Date(EPOCH + p.since[i] * DAY).toISOString().slice(0, 7) : '',
    active: !!(p.flags[i] & 16),
    history: ((await col('pages').findOne({ pageId: s.ids[i] }, { projection: { adHistory: 1 } }))?.adHistory || []).slice(-12), // ads per month (adCheck.js)
    rankDistrict: s.biz.rd[i],
    districtTotal: s.biz.distTotal[dist],
    rankCategoryDistrict: s.biz.rcd[i],
    categoryDistrictTotal: s.biz.catDistTotal[`${dist}:${cat}`] || 0,
    topPercent: Math.max(1, Math.ceil(((i + 1) / n) * 100)),
    adLibrary: `https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=BD&view_all_page_id=${encodeURIComponent(s.ids[i])}`,
  };
}

/** Where a division, district or area really is for the map: the busiest ~1 km spot of its businesses (the middle of
 *  the 3×3 cells around the densest one), not the middle of its land — Dhaka district's land centre is out in Savar,
 *  its businesses are in Gulshan, Dhanmondi, Motijheel. Businesses placed only "somewhere in the district" don't count. */
export function anchorsOf(s) {
  if (s.anchors) return s.anchors;
  const p = s.points;
  const groups = { d: new Map(), a: new Map(), v: new Map() };
  const add = (g, k, i) => (groups[g].get(k) || groups[g].set(k, []).get(k)).push(i);
  for (let i = 0; i < p.lng.length; i++) {
    if (p.acc?.[i] === 2) continue;
    add('d', p.dist[i], i);
    add('v', DISTRICTS[p.dist[i]]?.div, i);
    if (p.area[i] >= 0) add('a', p.area[i], i);
  }
  // an area: its busiest ~1 km; a district or division: its busiest ~4 km, so the pin lands in the town's middle
  // (Dhaka: around Tejgaon, not one busy street of Mirpur)
  const peak = (idx, C) => {
    const cells = new Map();
    for (const i of idx) {
      const k = `${Math.floor(p.lng[i] / C)},${Math.floor(p.lat[i] / C)}`;
      cells.set(k, (cells.get(k) || 0) + 1);
    }
    let best = null;
    let most = -1;
    for (const [k, n] of cells) if (n > most) [best, most] = [k, n];
    const [cx, cy] = best.split(',').map(Number);
    let x = 0;
    let y = 0;
    let n = 0;
    for (const i of idx) {
      const gx = Math.floor(p.lng[i] / C);
      const gy = Math.floor(p.lat[i] / C);
      if (Math.abs(gx - cx) <= 1 && Math.abs(gy - cy) <= 1) {
        x += p.lng[i];
        y += p.lat[i];
        n++;
      }
    }
    return [Math.round((x / n) * 1e4) / 1e4, Math.round((y / n) * 1e4) / 1e4];
  };
  const out = {};
  for (const [g, m] of Object.entries(groups)) {
    out[g] = {};
    for (const [k, idx] of m) if (idx.length >= 3) out[g][k] = peak(idx, g === 'a' ? 0.01 : 0.04);
  }
  s.anchors = out;
  return out;
}

// places, like Google Maps ("Banani", "Jamuna Future Park", "চকবাজার") — anyone; no business names in here
publicMapRoutes.get('/map/places', ah(async (req, res) => {
  limit(`places:${ipOf(req)}`, 600, 10 * 60e3);
  res.setHeader('Cache-Control', 'public, max-age=3600');
  const t = (await snapshot()).teaserObj;
  const an = anchorsOf(await snapshot());
  const results = searchPlaces(String(req.query.q || ''), 8, (d) => t.districts[d]?.pages || 0).map(({ ref, ...r }) => {
    const at = ref && an[ref.t]?.[ref.i];
    return at ? { ...r, lng: at[0], lat: at[1] } : r;
  });
  return { results };
}));
// The business search ("Is your business on the map?"). Names are compared spelling-blind: case, spaces and
// punctuation don't matter ("ghorerbazar" = "Ghorer Bazar"). The biggest advertisers — the brands people look up —
// (most followers / most ads) are found by any part of their name and with one typo; every other business only by (nearly) its whole name, so
// the search can't be used to list small shops ("fashion" → a list of names): that is what the paid plans are for.
const TOP_LIST = 100; // shown before anything is typed
/** The brands: the most-followed businesses on the map (all located in Bangladesh) and the 1,000 that run the most
 *  ads. `brandOrder` = most followers first (the top-100 list); `fol` = followers per point (for ranking). */
export function brandsOf(fol, n) {
  const byFollowers = Array.from({ length: n }, (_, i) => i).filter((i) => fol[i] > 0).sort((a, b) => fol[b] - fol[a]);
  const isBrand = new Uint8Array(n);
  for (const i of byFollowers.slice(0, 3000)) isBrand[i] = 1;
  for (let i = 0; i < Math.min(1000, n); i++) isBrand[i] = 1; // points come biggest advertisers first
  return { brandOrder: byFollowers.length ? byFollowers.slice(0, TOP_LIST) : Array.from({ length: Math.min(TOP_LIST, n) }, (_, i) => i), isBrand, fol };
}
const hitOf = (s, i) => {
  const p = s.points;
  return { slug: s.biz.slug[i], name: p.name[i], category: s.categories[p.cat[i]], place: (p.area[i] >= 0 ? `${AREAS[p.area[i]].en}, ` : '') + DISTRICTS[p.dist[i]].en, ads: p.ads[i], followers: s.fol?.[i] || 0 };
};
/** a and b differ by at most one letter (changed, added or left out) */
function oneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let d = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++d > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return d + (a.length - i) + (b.length - j) <= 1;
}
export function searchBusinesses(s, raw, max = 8) {
  const q = flat(String(raw || '').slice(0, 80));
  if (q.length < 2) return [];
  const scored = [];
  const n = s.flat.length;
  for (let i = 0; i < n; i++) {
    const name = s.flat[i];
    let score = -1;
    if (name === q) score = 0;
    else if (s.isBrand[i]) {
      if (name.startsWith(q)) score = 1;
      else if (name.includes(q)) score = 2;
      // one typo: the start of the name, give or take a letter
      else if (q.length >= 5 && [0, 1, -1].some((k) => oneEdit(name.slice(0, q.length + k), q))) score = 3;
    } else if (q.length >= 3 && name.startsWith(q) && q.length >= Math.max(6, Math.ceil(name.length * 0.8))) score = 1;
    if (score >= 0) {
      scored.push([score, i]);
      if (score === 0 && scored.length > 200) break;
    }
  }
  // typo matches only when nothing matched as typed
  if (scored.some(([sc]) => sc < 3)) scored.splice(0, scored.length, ...scored.filter(([sc]) => sc < 3));
  scored.sort((a, b) => a[0] - b[0] || (s.fol[b[1]] || 0) - (s.fol[a[1]] || 0) || a[1] - b[1]); // best match first, then the bigger brand
  return scored.slice(0, max).map(([, i]) => hitOf(s, i));
}
publicMapRoutes.get('/map/search', ah(async (req) => {
  limit(`search:${ipOf(req)}`, 240, 10 * 60e3);
  return { results: searchBusinesses(await snapshot(), req.query.q) };
}));
// the biggest advertisers in Bangladesh, for the search box before anything is typed
publicMapRoutes.get('/map/top-brands', ah(async (req, res) => {
  limit(`brands:${ipOf(req)}`, 120, 10 * 60e3);
  const s = await snapshot();
  res.setHeader('Cache-Control', 'public, max-age=900');
  return { results: s.brandOrder.map((i) => hitOf(s, i)) };
}));
publicMapRoutes.get('/map/b/:slug', ah(async (req, res) => {
  limit(`profile:${ipOf(req)}`, 300, 10 * 60e3);
  const prof = await profileBySlug(req.params.slug);
  if (!prof) return res.status(404).json({ error: 'This business is not on the map' });
  res.setHeader('Cache-Control', 'public, max-age=300');
  const { i, ...out } = prof;
  return out;
}));
// the shareable card as a picture: link previews and downloads (only public facts, never a contact)
publicMapRoutes.get('/map/card/:slug.png', ah(async (req, res) => {
  limit(`card:${ipOf(req)}`, 200, 10 * 60e3);
  const size = SIZES[req.query.size] ? req.query.size : 'og';
  const prof = await profileBySlug(req.params.slug);
  if (!prof) return res.status(404).json({ error: 'This business is not on the map' });
  const png = cardPng(prof, size, (await snapshot()).at);
  res.setHeader('Cache-Control', 'public, max-age=3600');
  if (req.query.download) res.setHeader('Content-Disposition', `attachment; filename="${prof.slug}-${size}.png"`);
  res.type('image/png').send(png);
}));
/** One district for its own page (/d/<slug>) and poster: counts, categories, areas, signals — never a name. */
export async function districtInfo(slug) {
  const t = (await snapshot()).teaserObj;
  const i = t.districts.findIndex((d) => distSlug(d.en) === String(slug));
  if (i < 0) return null;
  const d = t.districts[i];
  const ranked = t.districts.map((x, k) => ({ p: x.pages, k })).sort((a, b) => b.p - a.p);
  return {
    i,
    slug: distSlug(d.en),
    en: d.en,
    bn: d.bn,
    division: t.divisions[d.div]?.en || '',
    pages: d.pages,
    ads: d.ads,
    new7: d.new7 || 0,
    new30: d.new30 || 0,
    rank: ranked.findIndex((x) => x.k === i) + 1,
    sig: d.sig || {},
    top: (d.top || []).filter(([c]) => c !== 'Other'),
    areas: d.areas || [],
    lat: d.lat,
    lng: d.lng,
    total: t.totals.businesses,
    // other districts of the same division: links between district pages
    near: t.districts
      .filter((x, k) => x.div === d.div && k !== i)
      .sort((a, b) => b.pages - a.pages)
      .slice(0, 8)
      .map((x) => ({ en: x.en, slug: distSlug(x.en), pages: x.pages })),
    builtAt: t.builtAt,
  };
}
export async function allDistricts() {
  const t = (await snapshot()).teaserObj;
  return t.districts.map((d) => ({ en: d.en, slug: distSlug(d.en), pages: d.pages, div: t.divisions[d.div]?.en || '' }));
}

// each district's busiest spot (the map page's own district list flies there)
publicMapRoutes.get('/map/district-anchors', ah(async (req, res) => {
  limit(`anchors:${ipOf(req)}`, 120, 10 * 60e3);
  res.setHeader('Cache-Control', 'public, max-age=900');
  return { districts: anchorsOf(await snapshot()).d };
}));
publicMapRoutes.get('/map/districts', ah(async (req, res) => {
  limit(`districts:${ipOf(req)}`, 300, 10 * 60e3);
  res.setHeader('Cache-Control', 'public, max-age=600');
  return { districts: await allDistricts() };
}));
publicMapRoutes.get('/map/district/:slug', ah(async (req, res) => {
  limit(`district:${ipOf(req)}`, 300, 10 * 60e3);
  const d = await districtInfo(req.params.slug);
  if (!d) return res.status(404).json({ error: 'No such district' });
  res.setHeader('Cache-Control', 'public, max-age=600');
  const { i, ...out } = d;
  return out;
}));
// the shareable poster: all of Bangladesh, one division (?division=<slug>) or one district (?district=<slug>); post or
// story size. The pin stands on the place's busiest spot (anchorsOf).
publicMapRoutes.get('/map/poster.png', ah(async (req, res) => {
  limit(`poster:${ipOf(req)}`, 120, 10 * 60e3);
  const s = await snapshot();
  const t = s.teaserObj;
  const an = anchorsOf(s);
  let focus = null;
  const clean = (v) => (v ? String(v).replace(/[^a-z0-9-]/g, '') : '');
  const slug = clean(req.query.district);
  const div = clean(req.query.division);
  if (slug) {
    const d = await districtInfo(slug);
    if (!d) return res.status(404).json({ error: 'No such district' });
    focus = { type: 'district', i: d.i, at: an.d[d.i] };
  } else if (div) {
    const i = t.divisions.findIndex((v) => distSlug(v.en) === div);
    if (i < 0) return res.status(404).json({ error: 'No such division' });
    focus = { type: 'division', i, at: an.v[i] };
  }
  const size = req.query.size === 'story' ? 'story' : 'square';
  const png = posterPng(t, focus, size, s.at);
  res.setHeader('Cache-Control', 'public, max-age=1800');
  const name = slug || (div ? `${div}-division` : '');
  if (req.query.download) res.setHeader('Content-Disposition', `attachment; filename="bd-live-ad-map${name ? `-${name}` : ''}-${size}.png"`);
  res.type('image/png').send(png);
}));
publicMapRoutes.post('/map/waitlist', ah(async (req) => {
  limit(`waitlist:${ipOf(req)}`, 10, 60 * 60e3);
  const email = short(req.body?.email, 200).toLowerCase();
  const country = short(req.body?.country, 40);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw httpError(400, 'Enter a valid email');
  if (!country) throw httpError(400, 'Choose a country');
  await col('mapwaitlist').updateOne({ email, country }, { $setOnInsert: { email, country, at: new Date() } }, { upsert: true });
  return { ok: true };
}));

/** Signed in (and email confirmed): mounted after requireVerified. */
export const userMapRoutes = express.Router();
// ---------- what each signed-in user does on the map (Admin → Map users); never blocks the request
export async function mapEvent(req, type, data = {}) {
  try {
    const at = new Date();
    await col('mapevents').insertOne({ userId: req.user._id, workspaceId: req.user.workspaceId, type, data, at, ip: req.get('cf-connecting-ip') || req.ip || '' });
    await col('users').updateOne({ _id: req.user._id }, { $set: { mapSeenAt: at } });
  } catch (e) {
    log('warn', `Map event: ${e.message}`).catch(() => {});
  }
}
// events the page itself reports (what the server can't see: downloads, searches, filters)
const CLIENT_EVENTS = new Set(['poster-download', 'card-download', 'search', 'filter', 'near-me', 'view-business', 'earn-open', 'district', 'contact']);
userMapRoutes.post('/map/event', ah(async (req) => {
  limit(`event:${req.user._id}`, 300, 60 * 60e3);
  const type = String(req.body?.type || '');
  if (!CLIENT_EVENTS.has(type)) throw httpError(400, 'Unknown event');
  const data = {};
  for (const [k, v] of Object.entries(req.body?.data || {}).slice(0, 6)) data[short(k, 20)] = typeof v === 'number' ? v : short(v, 80);
  await mapEvent(req, type, data);
  return { ok: true };
}));

userMapRoutes.get('/map/data', ah(async (req, res) => {
  limit(`data:${req.user._id}`, 60, 60 * 60e3);
  // "opened the map" — once per half hour is enough for the activity list
  if (!req.user.mapSeenAt || Date.now() - new Date(req.user.mapSeenAt).getTime() > 30 * 60e3) await mapEvent(req, 'open-map');
  const s = await snapshot();
  sendJson(res, (await canSeeNames(req)) ? s.data : s.dataLocked, 'private, no-store');
}));
// ---------- one business's card, and map credits ("View details" = 1 credit on plans without names)
/** The free credits: 20 + 10 + 10 + 60 = 100. Each one is given once per account. */
export const MAP_BONUS = { welcome: 20, ...CONNECT_BONUS, post: 60 };
export const SHARE_CREDITS = MAP_BONUS.post;
const BIZ_FIELDS = { pageName: 1, category: 1, adCount: 1, firstAdDate: 1, lastSeenAt: 1, adStatus: 1, adsNow: 1, adCheckedAt: 1, adHistory: 1, lastAdAt: 1, followers: 1, geo: 1, ins: 1, phones: 1, whatsapp: 1, emails: 1, website: 1, orderVia: 1, adFormats: 1, siteType: 1, sitePlatform: 1 };

async function pageAt(i) {
  const s = await snapshot();
  const pageId = s.ids[Number(i)];
  if (!pageId) throw httpError(404, 'Not found');
  const p = await col('pages').findOne({ pageId, mapHidden: { $ne: true } }, { projection: BIZ_FIELDS });
  if (!p) throw httpError(404, 'Not found');
  return { s, pageId, p };
}
const clean = (list, n) => [...new Set((list || []).map((x) => String(x || '').trim()).filter(Boolean))].slice(0, n);
const siteUrl = (u) => (!u ? '' : /^https?:\/\//i.test(u) ? u : `https://${u}`);

/** The card; `open` = everything (paid plan, or opened with a credit): name, ad text, links and the real contacts.
 *  Closed: the contacts are masked here, on the server, and the name and links are left out. */
function cardOf({ s, pageId, p }, i, open) {
  const out = {
    locked: !open,
    name: p.pageName,
    category: p.category || '',
    place: p.geo?.dist != null ? placeName(p.geo) : '',
    division: p.geo?.div != null ? DIVISIONS[p.geo.div].en : '',
    ads: p.adCount || 0,
    since: p.firstAdDate || '',
    active: p.adCheckedAt ? p.adStatus === 'live' : !!p.lastSeenAt && Date.now() - new Date(p.lastSeenAt).getTime() < 14 * DAY,
    adsNow: p.adStatus === 'live' ? p.adsNow || 0 : 0,
    history: (p.adHistory || []).slice(-12), // ads running per month (adCheck.js)
    followers: p.followers || '',
    hook: short(p.ins?.bestHook, 110),
    offers: (p.ins?.offers || []).slice(0, 5),
    priceMin: p.ins?.priceMin || null,
    priceMax: p.ins?.priceMax || null,
    siteType: p.siteType || '',
    platform: p.sitePlatform || '',
    lastSeen: p.lastSeenAt || null,
    slug: s.biz.slug[Number(i)],
    signals: s.points.flags[Number(i)] & ~31, // its opportunity signals (left out below when the card is closed)
    adLibrary: `https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=BD&view_all_page_id=${encodeURIComponent(pageId)}`,
    orderVia: (p.orderVia || []).slice(0, 4),
    formats: (p.adFormats || []).slice(0, 3),
    // masked here — the real values stay on the server
    phone: maskPhone((p.phones || [])[0]),
    whatsapp: maskPhone((p.whatsapp || [])[0]),
    email: maskEmail((p.emails || [])[0]),
    website: maskSite(p.website),
  };
  if (open) {
    // opened: the real contacts (every number and address the Page publishes, a few of each)
    const phones = clean(p.phones, 3);
    const whatsapp = clean(p.whatsapp, 2);
    const emails = clean(p.emails, 3);
    Object.assign(out, { phone: phones[0] || '', phones, whatsapp: whatsapp[0] || '', whatsapps: whatsapp, email: emails[0] || '', emails, website: siteUrl(p.website) });
  }
  // closed: nothing that leads to the Page — no name, no ad text (it often says the brand), no links
  else Object.assign(out, { name: maskName(p.pageName), hook: '', slug: '', adLibrary: '', website: '', signals: 0 });
  return out;
}
const revealed = (req, pageId) => col('mapreveals').findOne({ workspaceId: req.user.workspaceId, pageId }, { projection: { _id: 1 } });
const creditsOf = async (req) => (await col('workspaces').findOne({ _id: req.user.workspaceId }, { projection: { mapCredits: 1, mapShare: 1, mapBonus: 1 } })) || {};

/** The welcome credits on the first visit (the email is already confirmed: requireVerified runs first), and the
 *  top-up for posts shared when a post gave only 10. Each update runs once: it only matches while not done yet. */
async function giveWelcome(req) {
  const ws = req.user.workspaceId;
  const w = await col('workspaces').findOneAndUpdate(
    { _id: ws, 'mapBonus.welcome': { $exists: false } },
    { $set: { 'mapBonus.welcome': new Date() }, $inc: { mapCredits: MAP_BONUS.welcome } },
    { projection: { _id: 1 } },
  );
  if (w) await mapEvent(req, 'bonus', { kind: 'welcome', credits: MAP_BONUS.welcome });
  const old = await col('workspaces').findOneAndUpdate(
    { _id: ws, mapShare: { $exists: true }, 'mapShare.credits': { $exists: false } },
    { $set: { 'mapShare.credits': SHARE_CREDITS }, $inc: { mapCredits: SHARE_CREDITS - 10 } },
    { projection: { _id: 1 } },
  );
  if (old) await mapEvent(req, 'bonus', { kind: 'post-topup', credits: SHARE_CREDITS - 10 });
}

userMapRoutes.get('/map/business/:i', ah(async (req) => {
  limit(`biz:${req.user._id}`, 400, 60 * 60e3);
  const b = await pageAt(req.params.i);
  const open = (await canSeeNames(req)) || !!(await revealed(req, b.pageId));
  return cardOf(b, req.params.i, open);
}));

/** What this account has on the map: names (paid), credits, whether the share bonus was taken, and what it revealed. */
userMapRoutes.get('/map/me', ah(async (req) => {
  await giveWelcome(req);
  const names = await canSeeNames(req);
  const w = await creditsOf(req);
  const links = await col('socialLinks').find({ workspaceId: req.user.workspaceId }, { projection: { provider: 1, name: 1 } }).toArray();
  const linked = (p) => links.find((l) => l.provider === p);
  const s = await snapshot();
  const list = names ? [] : await col('mapreveals').find({ workspaceId: req.user.workspaceId }, { projection: { pageId: 1 } }).limit(5000).toArray();
  const at = new Map(s.ids.map((id, i) => [id, i]));
  return {
    names,
    credits: w.mapCredits || 0,
    shareClaimed: !!w.mapShare,
    shareCredits: SHARE_CREDITS,
    // the 4 ways to free credits, for the "Get free credits" list: done or not, and how many each gives
    bonus: {
      total: Object.values(MAP_BONUS).reduce((a, b) => a + b, 0),
      welcome: { credits: MAP_BONUS.welcome, done: !!w.mapBonus?.welcome },
      facebook: { credits: MAP_BONUS.facebook, done: !!w.mapBonus?.facebook, ready: connectReady('facebook'), name: linked('facebook')?.name || '' },
      linkedin: { credits: MAP_BONUS.linkedin, done: !!w.mapBonus?.linkedin, ready: connectReady('linkedin'), name: linked('linkedin')?.name || '' },
      post: { credits: SHARE_CREDITS, done: !!w.mapShare },
    },
    // the businesses this account already opened, with their real names (shown in the list and on the map)
    revealed: list.map((r) => at.get(r.pageId)).filter((i) => i != null).map((i) => ({ i, name: s.points.name[i] })),
  };
}));

/** "View details": 1 credit opens one business for good (the same business never costs twice). */
userMapRoutes.post('/map/reveal/:i', ah(async (req, res) => {
  limit(`reveal:${req.user._id}`, 120, 60 * 60e3);
  const b = await pageAt(req.params.i);
  if ((await canSeeNames(req)) || (await revealed(req, b.pageId))) return { card: cardOf(b, req.params.i, true), credits: (await creditsOf(req)).mapCredits || 0 };
  const w = await col('workspaces').findOneAndUpdate({ _id: req.user.workspaceId, mapCredits: { $gte: 1 } }, { $inc: { mapCredits: -1 } }, { returnDocument: 'after', projection: { mapCredits: 1 } });
  if (!w) return res.status(402).json({ error: 'No credits left', credits: 0 });
  try {
    await col('mapreveals').insertOne({ workspaceId: req.user.workspaceId, pageId: b.pageId, userId: req.user._id, at: new Date() });
  } catch (e) {
    // opened twice at the same moment: give the credit back
    if (e.code === 11000) await col('workspaces').updateOne({ _id: req.user.workspaceId }, { $inc: { mapCredits: 1 } });
    else throw e;
  }
  await mapEvent(req, 'reveal', { pageId: b.pageId, name: short(b.p.pageName, 80) });
  return { card: cardOf(b, req.params.i, true), credits: w.mapCredits };
}));

/** Post about the map on social media, paste the post's link → 60 credits, once per account. The link is kept for
 *  review (Admin → Map users → take back a fake one). */
const SOCIAL_POST = /^https?:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.watch|linkedin\.com|lnkd\.in|instagram\.com|x\.com|twitter\.com|threads\.net|threads\.com|tiktok\.com|youtube\.com|youtu\.be)\/[^\s]{6,}$/i;
userMapRoutes.post('/map/share-claim', ah(async (req) => {
  limit(`share:${req.user._id}`, 10, 60 * 60e3);
  const url = String(req.body?.url || '').trim().slice(0, 500);
  if (!SOCIAL_POST.test(url) || /\/(login|ads\/library|sharer|share\?|signup|accounts\/)/i.test(url)) {
    throw httpError(400, 'Paste the link of your post (Facebook, LinkedIn, Instagram, X, TikTok…): open your post → Share → Copy link.');
  }
  if (await col('mapshares').findOne({ url })) throw httpError(409, 'This post link was already used.');
  const w = await col('workspaces').findOneAndUpdate(
    { _id: req.user.workspaceId, mapShare: { $exists: false } },
    { $set: { mapShare: { url, at: new Date(), userId: req.user._id, credits: SHARE_CREDITS } }, $inc: { mapCredits: SHARE_CREDITS } },
    { returnDocument: 'after', projection: { mapCredits: 1 } },
  );
  if (!w) throw httpError(409, 'You already got your free credits for sharing.');
  try {
    await col('mapshares').insertOne({ url, workspaceId: req.user.workspaceId, userId: req.user._id, email: req.user.email, at: new Date() });
  } catch (e) {
    if (e.code !== 11000) throw e;
    // someone else used the same link at the same moment: undo
    await col('workspaces').updateOne({ _id: req.user.workspaceId }, { $unset: { mapShare: '' }, $inc: { mapCredits: -SHARE_CREDITS } });
    throw httpError(409, 'This post link was already used.');
  }
  await log('info', `Map share: ${req.user.email} → ${url}`);
  await mapEvent(req, 'share-claim', { url });
  return { ok: true, credits: w.mapCredits };
}));
