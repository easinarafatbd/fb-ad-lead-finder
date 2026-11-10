// Market Map (admin only): every Facebook Page the platform has collected, placed on a map of Bangladesh from the
// address on the Page (locate.js). One entry per Page — the shared `pages` collection — however many users found it.
//
//   GET /api/admin/market-map                 every placed Page as compact columns (+ names for the filters), cached
//   GET /api/admin/market-map/district/:id    one district: top categories, top Pages, areas, which users found them
import express from 'express';
import { col, log } from '../db.js';
import { oid } from '../projects.js';
import { AREAS, DISTRICTS, DIVISIONS, GEO_VERSION, geoOf } from './locate.js';

const DAY = 86400e3;
const EPOCH = Date.UTC(2025, 0, 1); // "day" numbers in the map data count from here
const CACHE_MS = 10 * 60 * 1000;
const TOP_CATS = 24; // categories with their own colour; the rest are "Other"
const MAX_WS_BITS = 50; // users with their own filter bit; the rest share the last one

/** Pages whose address has not been read by this version of locate() get their location now. */
export async function fillGeo({ batch = 1000 } = {}) {
  let done = 0;
  for (;;) {
    const pages = await col('pages')
      .find({ address: { $nin: [null, ''] }, 'geo.v': { $ne: GEO_VERSION } }, { projection: { pageId: 1, address: 1 } })
      .limit(batch)
      .toArray();
    if (!pages.length) break;
    await col('pages').bulkWrite(pages.map((p) => ({ updateOne: { filter: { _id: p._id }, update: { $set: { geo: geoOf(p.address) } } } })), { ordered: false });
    done += pages.length;
    if (pages.length < batch) break;
  }
  return done;
}

// a fixed small offset per Page, so Pages in the same area spread into a cloud instead of one dot
export function jitter(pageId, radius) {
  let h = 2166136261;
  for (const ch of String(pageId)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const a = ((h >>> 0) % 3600) / 3600 * 2 * Math.PI;
  const r = Math.sqrt((((h >>> 12) % 1000) + 1) / 1001) * radius;
  return [Math.cos(a) * r, Math.sin(a) * r * 0.92];
}
const r4 = (n) => Math.round(n * 1e4) / 1e4;
const hasContact = (p) => (p.phones?.length || 0) + (p.whatsapp?.length || 0) + (p.emails?.length || 0) > 0;

async function build() {
  const t0 = Date.now();
  const filled = await fillGeo();
  const [pages, owners, wsList, totalPages, withAddress, keywords] = await Promise.all([
    col('pages')
      .find({ 'geo.dist': { $exists: true } }, { projection: { pageId: 1, geo: 1, category: 1, adCategory: 1, adCount: 1, createdAt: 1, lastSeenAt: 1, phones: 1, whatsapp: 1, emails: 1 } })
      .toArray(),
    col('leads').aggregate([{ $group: { _id: '$pageId', ws: { $addToSet: '$workspaceId' } } }], { allowDiskUse: true }).toArray(),
    col('leads').aggregate([{ $group: { _id: '$workspaceId', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $lookup: { from: 'workspaces', localField: '_id', foreignField: '_id', as: 'w' } }, { $project: { n: 1, name: { $first: '$w.name' } } }]).toArray(),
    col('pages').countDocuments({}),
    col('pages').countDocuments({ address: { $nin: [null, ''] } }),
    col('jobs').aggregate([{ $match: { kind: { $ne: 'links' } } }, { $group: { _id: { $toLower: '$keyword' }, searches: { $sum: 1 }, ads: { $sum: { $ifNull: ['$adsSeen', 0] } }, pages: { $sum: { $size: { $ifNull: ['$pageIds', []] } } } } }, { $sort: { ads: -1 } }, { $limit: 30 }]).toArray(),
  ]);

  // users: the biggest get their own bit for the "whose data" filter
  const workspaces = wsList.slice(0, MAX_WS_BITS).map((w) => ({ id: String(w._id), name: (w.name || 'Workspace').replace(/'s workspace$/i, ''), leads: w.n }));
  if (wsList.length > MAX_WS_BITS) workspaces.push({ id: 'others', name: `${wsList.length - MAX_WS_BITS} more users`, leads: wsList.slice(MAX_WS_BITS).reduce((s, w) => s + w.n, 0) });
  const wsBit = new Map(workspaces.map((w, i) => [w.id, i]));
  const ownersOf = new Map(owners.map((o) => [o._id, o.ws]));

  const catOf = (p) => (p.category || p.adCategory || '').trim() || 'Uncategorised';
  const catCount = new Map();
  for (const p of pages) catCount.set(catOf(p), (catCount.get(catOf(p)) || 0) + 1);
  const categories = [...catCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, TOP_CATS).map(([name]) => name);
  const catIdx = new Map(categories.map((c, i) => [c, i]));
  categories.push('Other');

  const now = Date.now();
  const cols = { lng: [], lat: [], dist: [], area: [], cat: [], ads: [], day: [], ws: [], flags: [] };
  for (const p of pages) {
    const g = p.geo;
    const radius = g.prec === 'area' ? (AREAS[g.area]?.hood ? 0.009 : 0.03) : 0.07;
    const [dx, dy] = jitter(p.pageId, radius);
    let mask = 0;
    for (const w of ownersOf.get(p.pageId) || []) {
      const bit = wsBit.get(String(w)) ?? wsBit.get('others');
      if (bit != null && Math.floor(mask / 2 ** bit) % 2 === 0) mask += 2 ** bit;
    }
    const seen = p.lastSeenAt ? new Date(p.lastSeenAt).getTime() : 0;
    cols.lng.push(r4(g.lng + dx));
    cols.lat.push(r4(g.lat + dy));
    cols.dist.push(g.dist);
    cols.area.push(g.area ?? -1);
    cols.cat.push(catIdx.get(catOf(p)) ?? categories.length - 1);
    cols.ads.push(Math.max(1, Number(p.adCount) || 1));
    cols.day.push(Math.max(0, Math.floor(((p.createdAt ? new Date(p.createdAt).getTime() : now) - EPOCH) / DAY)));
    cols.ws.push(mask);
    // 1 = has a phone / WhatsApp / email, 2 = an ad seen in the last 14 days, 4 = placed to an area (not only a district)
    cols.flags.push((hasContact(p) ? 1 : 0) + (now - seen < 14 * DAY ? 2 : 0) + (g.prec === 'area' ? 4 : 0));
  }

  const data = {
    computedAt: new Date(),
    tookMs: 0,
    epoch: EPOCH,
    today: Math.floor((now - EPOCH) / DAY),
    totals: { pages: totalPages, withAddress, placed: pages.length, workspaces: wsList.length },
    divisions: DIVISIONS.map((d) => ({ en: d.en, bn: d.bn, lat: d.lat, lng: d.lng })),
    districts: DISTRICTS.map((d) => ({ en: d.en, bn: d.bn, div: d.div, lat: d.lat, lng: d.lng })),
    areas: AREAS.map((a) => ({ en: a.en, dist: a.dist, lat: a.lat, lng: a.lng })),
    categories,
    workspaces,
    keywords: keywords.map((k) => ({ keyword: k._id, searches: k.searches, ads: k.ads, pages: k.pages })),
    points: cols,
  };
  data.tookMs = Date.now() - t0;
  await col('mapcache').updateOne({ _id: 'bd' }, { $set: { data: JSON.stringify(data), at: new Date() } }, { upsert: true });
  log('info', `Market map: ${pages.length} Pages placed (${filled} new locations) in ${data.tookMs} ms`).catch(() => {});
  return data;
}

let building = null;
const rebuild = () => (building ||= build().finally(() => (building = null)));

/** The cached map data; older than 10 minutes → served as is while a fresh copy is built. */
export async function marketMap({ fresh = false } = {}) {
  const c = await col('mapcache').findOne({ _id: 'bd' });
  if (!c || fresh) return rebuild();
  if (Date.now() - c.at.getTime() > CACHE_MS) rebuild().catch((e) => log('warn', `Market map: ${e.message}`));
  return JSON.parse(c.data);
}

async function districtDetail(id, { cat, ws }) {
  const map = await marketMap();
  const q = { 'geo.dist': id };
  if (cat != null && cat !== '') {
    const i = Number(cat);
    const named = map.categories.slice(0, -1);
    if (i === named.length) q.category = { $nin: named };
    else if (named[i]) q.category = named[i];
  }
  if (ws) {
    // only the Pages this user (or the smaller users together) collected
    const named = map.workspaces.filter((w) => w.id !== 'others').map((w) => oid(w.id));
    const owner = ws === 'others' ? { $nin: named } : oid(ws);
    if (!owner) return { error: 'No such user' };
    const ids = await col('pages').distinct('pageId', q);
    q.pageId = { $in: await col('leads').distinct('pageId', { workspaceId: owner, pageId: { $in: ids } }) };
  }
  const [sum] = await col('pages')
    .aggregate([
      { $match: q },
      {
        $group: {
          _id: null,
          pages: { $sum: 1 },
          ads: { $sum: { $ifNull: ['$adCount', 0] } },
          contact: { $sum: { $cond: [{ $gt: [{ $add: [{ $size: { $ifNull: ['$phones', []] } }, { $size: { $ifNull: ['$whatsapp', []] } }, { $size: { $ifNull: ['$emails', []] } }] }, 0] }, 1, 0] } },
          active: { $sum: { $cond: [{ $gt: ['$lastSeenAt', new Date(Date.now() - 14 * DAY)] }, 1, 0] } },
        },
      },
    ])
    .toArray();
  const [cats, areas, top] = await Promise.all([
    col('pages').aggregate([{ $match: q }, { $group: { _id: { $ifNull: ['$category', ''] }, pages: { $sum: 1 }, ads: { $sum: { $ifNull: ['$adCount', 0] } } } }, { $sort: { pages: -1 } }, { $limit: 10 }]).toArray(),
    col('pages').aggregate([{ $match: { ...q, 'geo.area': { $ne: null } } }, { $group: { _id: '$geo.area', pages: { $sum: 1 }, ads: { $sum: { $ifNull: ['$adCount', 0] } } } }, { $sort: { pages: -1 } }, { $limit: 12 }]).toArray(),
    col('pages')
      .find(q, { projection: { pageId: 1, pageName: 1, pageUrl: 1, category: 1, adCount: 1, followers: 1, phones: 1, whatsapp: 1, emails: 1, website: 1, address: 1, lastSeenAt: 1, geo: 1 } })
      .sort({ adCount: -1 })
      .limit(20)
      .toArray(),
  ]);
  const owners = await col('leads').aggregate([{ $match: { pageId: { $in: top.map((p) => p.pageId) } } }, { $group: { _id: '$pageId', ws: { $addToSet: '$workspaceId' } } }]).toArray();
  const wsName = new Map(map.workspaces.map((w) => [w.id, w.name]));
  const ownerOf = new Map(owners.map((o) => [o._id, o.ws.map((w) => wsName.get(String(w)) || 'Another user')]));
  return {
    district: { id, en: DISTRICTS[id].en, bn: DISTRICTS[id].bn, division: DIVISIONS[DISTRICTS[id].div].en },
    totals: sum || { pages: 0, ads: 0, contact: 0, active: 0 },
    categories: cats.map((c) => ({ name: c._id || 'Uncategorised', pages: c.pages, ads: c.ads })),
    areas: areas.map((a) => ({ name: AREAS[a._id]?.en || '—', pages: a.pages, ads: a.ads })),
    pages: top.map((p) => ({
      pageId: p.pageId,
      name: p.pageName || p.pageId,
      url: p.pageUrl || `https://www.facebook.com/${p.pageId}`,
      category: p.category || '',
      ads: p.adCount || 0,
      followers: p.followers || '',
      area: p.geo?.area != null ? AREAS[p.geo.area]?.en : '',
      phone: (p.phones || [])[0] || '',
      whatsapp: (p.whatsapp || [])[0] || '',
      email: (p.emails || [])[0] || '',
      website: p.website || '',
      active: !!p.lastSeenAt && Date.now() - new Date(p.lastSeenAt).getTime() < 14 * DAY,
      users: ownerOf.get(p.pageId) || [],
    })),
  };
}

const r = express.Router();
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).then((out) => out !== undefined && !res.headersSent && res.json(out)).catch(next);
r.get('/market-map', ah(async (req) => marketMap({ fresh: req.query.fresh === '1' })));
r.get('/market-map/district/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || !DISTRICTS[id]) return res.status(404).json({ error: 'No such district' });
  return districtDetail(id, { cat: req.query.cat, ws: req.query.ws ? String(req.query.ws) : '' });
}));
export default r;
