// Google Ads Leads (plugin "googleAds"): Bangladeshi businesses that advertise on Google, from Google's public
// Ads Transparency Center (adstransparency.google.com — the same calls its own web page makes; no login).
//
//   1. a keyword → up to 10 advertisers + 10 websites (SearchSuggestions); only advertisers registered in BD stay
//   2. each advertiser → its latest 40 ads (SearchCreatives): how many in all, format, first / last day shown
//   3. a website that belongs to one of them (or ends in .bd) → which advertiser runs its ads (SearchCreatives by
//      domain), then its home and contact pages → phone, email, WhatsApp, Facebook page (Google shows no contacts)
//
// Shared (every account sees the same facts):  gadvertisers  _id = Google's advertiser ID (AR…)
//                                              gsites        _id = website domain
// Per account:                                 gsearches     one search (keywords, progress)
//                                              gleads        { workspaceId, advertiserId } — the account's leads
//
// One search runs at a time on the engine, slowly (a few seconds between Google calls), through the rotating
// proxies when there are any — Google shows a captcha to an IP that asks too much.
import express from 'express';
import { ProxyAgent, fetch } from 'undici';
import { col, httpError, log } from './db.js';
import { getSettings } from './settings.js';
import { adlibProxyPool, isTeamWorkspace } from './adlibCollector.js';
import { fetchText } from './contacts.js';
import { BD_PHONE_RE, EMAIL_RE, cleanEmails, uniqPhones } from './util.js';
import { isEngine } from './roles.js';
import { requirePlugin } from './plugins.js';

const RPC = 'https://adstransparency.google.com/anji/_/rpc';
const BD = 2050; // Bangladesh in Google's region list
const DAY = 86400e3;
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const MAX_KEYWORDS = 100;
const ADV_FRESH_DAYS = 3; // an advertiser's ads are fetched again after this many days
const SITE_FRESH_DAYS = 30; // a website's contacts / owner are looked up again after this many days

export const KEYWORD_PACKS = {
  starter: {
    name: 'Bangladesh starter (50)',
    keywords: [
      'bangladesh', 'dhaka', 'chittagong', 'sylhet', 'khulna', 'rajshahi', 'bd', 'shop bd', 'online shop', 'fashion',
      'clothing', 'saree', 'panjabi', 'cosmetics', 'skin care', 'perfume', 'gadget', 'mobile', 'laptop', 'electronics',
      'furniture', 'real estate', 'property', 'apartment', 'developers', 'builders', 'hospital', 'clinic', 'diagnostic', 'dental',
      'pharma', 'school', 'university', 'coaching', 'ielts', 'study abroad', 'travel', 'tours', 'hotel', 'resort',
      'restaurant', 'food', 'courier', 'logistics', 'it solution', 'software', 'digital marketing', 'agency', 'bank', 'insurance',
    ],
  },
  shops: {
    name: 'Online shops (30)',
    keywords: [
      'bd shop', 'online bd', 'store bd', 'mart', 'bazar', 'shopping', 'brand bd', 'boutique', 'jewellery', 'watch',
      'shoes', 'bag', 'baby shop', 'toys', 'organic food', 'grocery', 'honey', 'tea', 'books', 'gift',
      'home decor', 'kitchen', 'electronics bd', 'computer', 'camera', 'phone bd', 'accessories', 'beauty', 'hijab', 'islamic',
    ],
  },
  services: {
    name: 'Services (30)',
    keywords: [
      'consultancy', 'visa', 'immigration', 'study in', 'scholarship', 'training', 'academy', 'institute', 'law firm', 'lawyer',
      'accounting', 'interior', 'architect', 'construction', 'cleaning', 'pest control', 'car rental', 'rent a car', 'printing', 'packaging',
      'web design', 'software company', 'seo', 'hosting', 'domain', 'event', 'wedding', 'photography', 'catering', 'security',
    ],
  },
};

// ---------------- talking to Google ----------------
let nextAt = 0; // the next moment a Google call may go out (one at a time, a few seconds apart)
let blockedInRow = 0;
// what Google is doing to us — kept in settings 'googleads' too (the web processes show it, the engine counts it)
const googleState = { requests: 0, blocked: 0, restingUntil: 0, lastBlockAt: null };
let stateSavedAt = 0;
function saveState(force = false) {
  if (!force && Date.now() - stateSavedAt < 15000) return;
  stateSavedAt = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const { requests, blocked } = googleState;
  googleState.requests = 0;
  googleState.blocked = 0;
  col('settings')
    .updateOne(
      { _id: 'googleads' },
      { $inc: { [`days.${today}.requests`]: requests, [`days.${today}.blocked`]: blocked }, $set: { restingUntil: new Date(googleState.restingUntil), ...(googleState.lastBlockAt ? { lastBlockAt: googleState.lastBlockAt } : {}) } },
      { upsert: true },
    )
    .catch(() => {});
}
async function loadState() {
  const s = (await col('settings').findOne({ _id: 'googleads' })) || {};
  const today = s.days?.[new Date().toISOString().slice(0, 10)] || {};
  return { requestsToday: today.requests || 0, blockedToday: today.blocked || 0, lastBlockAt: s.lastBlockAt || null, resting: s.restingUntil && new Date(s.restingUntil) > new Date() ? s.restingUntil : null };
}
const agents = new Map();
const agentFor = (p) => {
  if (!p) return undefined;
  if (!agents.has(p.id)) {
    agents.set(p.id, new ProxyAgent({ uri: `http://${p.host}:${p.port}`, token: p.user ? `Basic ${Buffer.from(`${p.user}:${p.pass}`).toString('base64')}` : undefined, connect: { timeout: 15000 } }));
  }
  return agents.get(p.id);
};
let rr = Math.floor(Math.random() * 1000);
async function pool() {
  const all = adlibProxyPool(await getSettings());
  const resi = all.filter((p) => p.group === 'rotating');
  return resi.length ? resi : all;
}
class Blocked extends Error {}

/** One call to the Transparency Center. Retries through other IPs; throws Blocked when Google keeps refusing. */
async function gcall(path, req) {
  const proxies = await pool();
  const gap = proxies.length ? 2500 : 4500;
  let last;
  for (let attempt = 0; attempt < 4; attempt++) {
    const wait = nextAt - Date.now();
    if (wait > 0) await sleep(wait);
    nextAt = Date.now() + gap;
    googleState.requests++;
    const proxy = proxies.length ? proxies[rr++ % proxies.length] : null;
    try {
      const r = await fetch(`${RPC}/${path}?authuser=`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': UA, origin: 'https://adstransparency.google.com', referer: 'https://adstransparency.google.com/' },
        body: `f.req=${encodeURIComponent(JSON.stringify(req))}`,
        redirect: 'manual',
        dispatcher: agentFor(proxy),
        signal: AbortSignal.timeout(25000),
      });
      const text = await r.text();
      if (r.status === 429 || (r.status >= 300 && r.status < 400) || /\/sorry\/|unusual traffic|captcha/i.test(text.slice(0, 3000))) {
        googleState.blocked++;
        googleState.lastBlockAt = new Date();
        saveState(true);
        last = new Blocked('Google asked for a captcha');
        if (++blockedInRow >= 6) throw last;
        await sleep(proxies.length ? 3000 : 20000);
        continue;
      }
      if (!r.ok) {
        last = new Error(`Google answered ${r.status}`);
        await sleep(3000);
        continue;
      }
      blockedInRow = 0;
      saveState();
      const i = text.indexOf('{');
      return i < 0 ? {} : JSON.parse(text.slice(i));
    } catch (e) {
      if (e instanceof Blocked) throw e;
      last = e;
      await sleep(2000);
    }
  }
  throw last || new Error('Google did not answer');
}

const num = (v) => {
  const n = Number(v && typeof v === 'object' ? v['1'] : v);
  return Number.isFinite(n) ? n : null;
};
const day = (sec) => (sec ? new Date(sec * 1000) : null);
const FORMAT = { 1: 'text', 2: 'image', 3: 'video' };
export const transparencyUrl = (id) => `https://adstransparency.google.com/advertiser/${id}?region=BD`;

/** A keyword → the Bangladeshi advertisers and every website Google suggests. */
export async function suggest(keyword) {
  const d = await gcall('SearchService/SearchSuggestions', { 1: keyword, 2: 10, 3: 10, 4: [BD], 5: { 1: 1 } });
  const advertisers = [];
  const domains = [];
  for (const it of d?.['1'] || []) {
    const a = it?.['1'];
    if (a?.['2'] && a['3'] === 'BD') advertisers.push({ id: String(a['2']), name: String(a['1'] || '').slice(0, 200), adsMin: num(a['4']?.['2']?.['1']), adsMax: num(a['4']?.['2']?.['2']) });
    const dm = it?.['2']?.['1'];
    if (dm) domains.push(String(dm).toLowerCase());
  }
  return { advertisers, domains };
}

/** An advertiser's latest 40 ads → counts, dates, formats, a few previews. */
export async function advertiserAds(id) {
  const d = await gcall('SearchService/SearchCreatives', { 2: 40, 3: { 12: { 1: '', 2: true }, 13: { 1: [id] }, 8: [BD] }, 7: { 1: 1, 2: 39, 3: BD } });
  const cr = d?.['1'] || [];
  const firsts = cr.map((c) => num(c['6'])).filter(Boolean);
  const lasts = cr.map((c) => num(c['7'])).filter(Boolean);
  const formats = { text: 0, image: 0, video: 0 };
  for (const c of cr) {
    const f = FORMAT[c['4']];
    if (f) formats[f]++;
  }
  const samples = cr.slice(0, 6).map((c) => ({
    id: String(c['2'] || ''),
    format: FORMAT[c['4']] || '',
    img: (JSON.stringify(c['3'] || '').match(/https:\/\/tpc\.googlesyndication\.com\/[^"\\\s]+/) || [''])[0].slice(0, 400),
    first: day(num(c['6'])),
    last: day(num(c['7'])),
  }));
  return {
    totalAds: Math.max(Number(d?.['4']) || 0, cr.length),
    firstShown: firsts.length ? day(Math.min(...firsts)) : null,
    lastShown: lasts.length ? day(Math.max(...lasts)) : null,
    formats,
    samples,
    name: cr[0]?.['12'] ? String(cr[0]['12']).slice(0, 200) : '',
  };
}

/** Which advertiser runs the ads for a website (in Bangladesh) — { id, name } or null. */
export async function domainOwner(domain) {
  const d = await gcall('SearchService/SearchCreatives', { 2: 3, 3: { 12: { 1: domain, 2: true }, 8: [BD] }, 7: { 1: 1, 2: 39, 3: BD } });
  const c = d?.['1']?.[0];
  return c?.['1'] ? { id: String(c['1']), name: String(c['12'] || '').slice(0, 200) } : null;
}

// ---------------- a website's contacts ----------------
const FB_SKIP = /^(sharer|share|plugins|dialog|tr|login|watch|groups|events|hashtag|policies|help|privacy|business|ads|profile\.php)$/i;
export function contactsFromHtml(html) {
  const phones = [];
  for (const m of html.matchAll(/href=["']tel:([^"']+)["']/gi)) phones.push(m[1]);
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
  phones.push(...(text.match(BD_PHONE_RE) || []));
  const whatsapp = [];
  for (const m of html.matchAll(/(?:wa\.me\/|api\.whatsapp\.com\/send\/?\?phone=|whatsapp:\/\/send\?phone=)\+?(\d{8,15})/gi)) whatsapp.push(m[1]);
  const facebook = [];
  for (const m of html.matchAll(/facebook\.com\/([A-Za-z0-9.\-_]{3,80})/gi)) if (!FB_SKIP.test(m[1])) facebook.push(`https://www.facebook.com/${m[1]}`);
  return { phones, emails: html.match(EMAIL_RE) || [], whatsapp, facebook };
}
export async function siteContacts(domain) {
  const out = { phones: [], emails: [], whatsapp: [], facebook: [] };
  let opened = false;
  for (const p of ['/', '/contact', '/contact-us']) {
    const html = await fetchText(`https://${domain}${p}`, 12000);
    if (!html) continue;
    opened = true;
    const c = contactsFromHtml(html);
    for (const k of Object.keys(out)) out[k].push(...c[k]);
  }
  return {
    opened,
    phones: uniqPhones(out.phones).slice(0, 5),
    emails: cleanEmails(out.emails).slice(0, 5),
    whatsapp: [...new Set(out.whatsapp.map((n) => (n.startsWith('0') ? `88${n}` : n)))].slice(0, 3),
    facebook: [...new Set(out.facebook.map((u) => u.toLowerCase()))].slice(0, 3),
  };
}

// ---------------- one search ----------------
const normName = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** Does this website look like it belongs to this advertiser? (lcbsdhaka.com ↔ "LCBS Dhaka") */
function looksLike(domain, name) {
  const label = normName(domain.split('.')[0]);
  const n = normName(name);
  if (label.length < 3 || n.length < 3) return false;
  return n.includes(label) || label.includes(n) || (n.length >= 5 && label.includes(n.slice(0, 5)));
}

async function saveAdvertiser(a, keyword) {
  const now = new Date();
  await col('gadvertisers').updateOne(
    { _id: a.id },
    { $set: { name: a.name, cc: 'BD', seenAt: now, ...(a.adsMax != null ? { adsMin: a.adsMin, adsMax: a.adsMax } : {}) }, $setOnInsert: { createdAt: now, domains: [] }, ...(keyword ? { $addToSet: { keywords: keyword } } : {}) },
    { upsert: true },
  );
  const doc = await col('gadvertisers').findOne({ _id: a.id }, { projection: { checkedAt: 1 } });
  if (!doc?.checkedAt || Date.now() - new Date(doc.checkedAt).getTime() > ADV_FRESH_DAYS * DAY) {
    const s = await advertiserAds(a.id);
    const { name, ...facts } = s;
    await col('gadvertisers').updateOne({ _id: a.id }, { $set: { ...facts, ...(name && !a.name ? { name } : {}), checkedAt: new Date() } });
  }
}

async function addLead(job, advertiserId, keyword) {
  const r = await col('gleads').updateOne(
    { workspaceId: job.workspaceId, advertiserId },
    { $setOnInsert: { createdAt: new Date() }, $addToSet: { searchIds: job._id, ...(keyword ? { keywords: keyword } : {}) } },
    { upsert: true },
  );
  return r.upsertedCount ? 1 : 0;
}

async function linkSite(domain, advertiserId) {
  const site = await col('gsites').findOne({ _id: domain });
  const fresh = (d) => d && Date.now() - new Date(d).getTime() < SITE_FRESH_DAYS * DAY;
  let owner = site?.advertiserId ?? undefined;
  if (!fresh(site?.ownerCheckedAt)) {
    const o = await domainOwner(domain);
    owner = o?.id || null;
    await col('gsites').updateOne({ _id: domain }, { $set: { advertiserId: owner, ownerName: o?.name || '', ownerCheckedAt: new Date() } }, { upsert: true });
  }
  if (!owner || (advertiserId && owner !== advertiserId)) return null;
  if (!fresh(site?.contactsAt)) {
    const c = await siteContacts(domain);
    await col('gsites').updateOne({ _id: domain }, { $set: { ...c, contactsAt: new Date() } });
  }
  await col('gadvertisers').updateOne({ _id: owner }, { $addToSet: { domains: domain } });
  return owner;
}

async function setStep(job, set) {
  await col('gsearches').updateOne({ _id: job._id }, { $set: { ...set, updatedAt: new Date() } });
}

async function runJob(job) {
  let found = job.found || 0;
  let rests = 0;
  for (let i = job.done || 0; i < job.keywords.length; i++) {
    const cur = await col('gsearches').findOne({ _id: job._id }, { projection: { state: 1 } });
    if (cur?.state !== 'running') return; // stopped
    const kw = job.keywords[i];
    await setStep(job, { step: `Searching “${kw}”` });
    try {
      const { advertisers, domains } = await suggest(kw);
      for (const a of advertisers) {
        await saveAdvertiser(a, kw);
        found += await addLead(job, a.id, kw);
      }
      // websites: those that look like one of these advertisers, and every .bd website
      for (const dm of domains) {
        const match = advertisers.find((a) => looksLike(dm, a.name));
        if (!match && !/\.bd$/.test(dm)) continue;
        await setStep(job, { step: `Reading ${dm}` });
        const owner = await linkSite(dm, match?.id || null);
        if (owner && !match) {
          // a .bd website whose advertiser was not among the suggestions: take it in too
          const site = await col('gsites').findOne({ _id: dm }, { projection: { ownerName: 1 } });
          await saveAdvertiser({ id: owner, name: site?.ownerName || dm }, kw);
          found += await addLead(job, owner, kw);
        }
      }
      // advertisers still without a website: search Google by their own name — its website suggestions usually
      // include theirs (once per SITE_FRESH_DAYS per advertiser)
      for (const a of advertisers) {
        const doc = await col('gadvertisers').findOne({ _id: a.id }, { projection: { domains: 1, siteTriedAt: 1 } });
        if (doc?.domains?.length || (doc?.siteTriedAt && Date.now() - new Date(doc.siteTriedAt).getTime() < SITE_FRESH_DAYS * DAY)) continue;
        await col('gadvertisers').updateOne({ _id: a.id }, { $set: { siteTriedAt: new Date() } });
        await setStep(job, { step: `Finding the website of ${a.name}` });
        const own = await suggest(a.name);
        for (const dm of own.domains.filter((d) => looksLike(d, a.name)).slice(0, 2)) {
          if (await linkSite(dm, a.id)) break;
        }
      }
      rests = 0;
    } catch (e) {
      if (!(e instanceof Blocked)) {
        await log('warn', `Google Ads: “${kw}” — ${e.message}`);
      } else {
        // Google wants a break: wait 10 minutes (3 times at most), then try this keyword again
        if (++rests > 3) throw new Error('Google is refusing requests right now — try again in a few hours. Everything found so far is kept.');
        blockedInRow = 0;
        googleState.restingUntil = Date.now() + 10 * 60e3;
        saveState(true);
        await setStep(job, { step: 'Google asked us to slow down — waiting 10 minutes' });
        await sleep(10 * 60e3);
        i--;
        continue;
      }
    }
    await col('gsearches').updateOne({ _id: job._id }, { $set: { done: i + 1, found, updatedAt: new Date() } });
  }
  await col('gsearches').updateOne({ _id: job._id, state: 'running' }, { $set: { state: 'done', step: '', doneAt: new Date(), found } });
}

let busy = false;
/** Every few seconds on the engine: start the next waiting search (one at a time). */
export async function kickGoogleAds() {
  if (!isEngine() || busy) return;
  busy = true;
  try {
    const job = await col('gsearches').findOneAndUpdate({ state: 'queued' }, { $set: { state: 'running', startedAt: new Date(), step: 'Starting' } }, { sort: { createdAt: 1 }, returnDocument: 'after' });
    if (!job) return;
    await runJob(job).catch(async (e) => {
      await col('gsearches').updateOne({ _id: job._id }, { $set: { state: 'failed', error: String(e.message).slice(0, 300), step: '', doneAt: new Date() } });
      await log('warn', `Google Ads search failed: ${e.message}`);
    });
  } finally {
    busy = false;
  }
}
/** Engine start: a search that was running goes back in line and goes on where it stopped. */
export async function resetGoogleAds() {
  await col('gsearches').updateMany({ state: 'running' }, { $set: { state: 'queued' } });
}
export async function ensureGoogleAdsIndexes() {
  await Promise.all([
    col('gleads').createIndex({ workspaceId: 1, advertiserId: 1 }, { unique: true }),
    col('gleads').createIndex({ workspaceId: 1, createdAt: -1 }),
    col('gsearches').createIndex({ workspaceId: 1, createdAt: -1 }),
    col('gsearches').createIndex({ state: 1, createdAt: 1 }),
  ]);
}

// ---------------- the account's leads ----------------
const ACTIVE_DAYS = 7;
const isActive = (a) => !!a?.lastShown && Date.now() - new Date(a.lastShown).getTime() < ACTIVE_DAYS * DAY;

export async function leadRows(ws, { searchId = '', q = '', filter = 'all', sort = 'ads' } = {}) {
  const gl = await col('gleads').find({ workspaceId: ws, ...(searchId ? { searchIds: searchId } : {}) }).sort({ createdAt: -1 }).limit(20000).toArray();
  const ads = new Map((await col('gadvertisers').find({ _id: { $in: gl.map((l) => l.advertiserId) } }).toArray()).map((a) => [a._id, a]));
  const domains = [...new Set([...ads.values()].flatMap((a) => a.domains || []))];
  const sites = new Map((await col('gsites').find({ _id: { $in: domains } }).toArray()).map((s) => [s._id, s]));
  const needle = q.trim().toLowerCase();
  let rows = gl
    .map((l) => {
      const a = ads.get(l.advertiserId);
      if (!a) return null;
      const ss = (a.domains || []).map((d) => sites.get(d)).filter(Boolean);
      const all = (k) => [...new Set(ss.flatMap((s) => s[k] || []))];
      return {
        id: a._id, name: a.name, url: transparencyUrl(a._id),
        totalAds: a.totalAds ?? a.adsMax ?? 0, active: isActive(a), firstShown: a.firstShown || null, lastShown: a.lastShown || null,
        formats: a.formats || {}, samples: (a.samples || []).slice(0, 3),
        websites: a.domains || [], phones: all('phones'), emails: all('emails'), whatsapp: all('whatsapp'), facebook: all('facebook'),
        keywords: l.keywords || [], addedAt: l.createdAt,
      };
    })
    .filter(Boolean);
  if (needle) rows = rows.filter((r) => [r.name, ...r.websites, ...r.keywords, ...r.phones, ...r.emails].some((x) => String(x).toLowerCase().includes(needle)));
  if (filter === 'active') rows = rows.filter((r) => r.active);
  if (filter === 'contact') rows = rows.filter((r) => r.phones.length || r.emails.length || r.whatsapp.length);
  if (filter === 'website') rows = rows.filter((r) => r.websites.length);
  const by = {
    ads: (a, b) => b.totalAds - a.totalAds,
    recent: (a, b) => new Date(b.lastShown || 0) - new Date(a.lastShown || 0),
    added: (a, b) => new Date(b.addedAt) - new Date(a.addedAt),
    name: (a, b) => a.name.localeCompare(b.name),
  };
  rows.sort(by[sort] || by.ads);
  return rows;
}

async function counts(ws) {
  const rows = await leadRows(ws);
  return {
    leads: rows.length,
    active: rows.filter((r) => r.active).length,
    website: rows.filter((r) => r.websites.length).length,
    contact: rows.filter((r) => r.phones.length || r.emails.length || r.whatsapp.length).length,
    ads: rows.reduce((n, r) => n + (r.totalAds || 0), 0),
  };
}

const searchDTO = (s) => ({
  id: s._id, name: s.name, keywords: s.keywords, total: s.keywords.length, done: s.done || 0, found: s.found || 0,
  state: s.state, step: s.step || '', error: s.error || '', createdAt: s.createdAt, doneAt: s.doneAt || null,
});

// ---------------- API ----------------
const r = express.Router();
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).then((out) => out !== undefined && !res.headersSent && res.json(out)).catch(next);
const need = (req) => requirePlugin(req, 'googleAds');

r.get('/google-ads', ah(async (req) => {
  await need(req);
  const searches = await col('gsearches').find({ workspaceId: req.ws }).sort({ createdAt: -1 }).limit(30).toArray();
  const waiting = await col('gsearches').countDocuments({ state: { $in: ['queued', 'running'] } });
  return {
    searches: searches.map(searchDTO),
    counts: await counts(req.ws),
    packs: Object.entries(KEYWORD_PACKS).map(([id, p]) => ({ id, name: p.name, keywords: p.keywords })),
    maxKeywords: MAX_KEYWORDS,
    inLine: waiting,
    resting: (await loadState()).resting,
  };
}));

r.post('/google-ads/searches', ah(async (req) => {
  await need(req);
  const raw = Array.isArray(req.body?.keywords) ? req.body.keywords : String(req.body?.keywords || '').split(/[\n,]+/);
  const keywords = [...new Set(raw.map((k) => String(k).trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 60)).filter((k) => k.length >= 2))];
  if (!keywords.length) throw httpError(400, 'Type at least one keyword');
  if (keywords.length > MAX_KEYWORDS) throw httpError(400, `At most ${MAX_KEYWORDS} keywords in one search`);
  const team = req.user.role === 'admin' || (await isTeamWorkspace(req.ws));
  if (!team) {
    const today = await col('gsearches').countDocuments({ workspaceId: req.ws, createdAt: { $gt: new Date(Date.now() - DAY) } });
    if (today >= 5) throw httpError(429, 'You can start 5 Google searches a day — try again tomorrow');
  }
  if (await col('gsearches').findOne({ workspaceId: req.ws, state: { $in: ['queued', 'running'] } })) throw httpError(409, 'A Google search is already running — wait for it or stop it first');
  const doc = {
    _id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
    workspaceId: req.ws, userId: req.user._id, name: String(req.body?.name || '').trim().slice(0, 80) || keywords.slice(0, 3).join(', ') + (keywords.length > 3 ? ` +${keywords.length - 3}` : ''),
    keywords, done: 0, found: 0, state: 'queued', createdAt: new Date(),
  };
  await col('gsearches').insertOne(doc);
  return searchDTO(doc);
}));

r.get('/google-ads/searches/:id', ah(async (req) => {
  await need(req);
  const s = await col('gsearches').findOne({ _id: String(req.params.id), workspaceId: req.ws });
  if (!s) throw httpError(404, 'Search not found');
  return searchDTO(s);
}));

r.delete('/google-ads/searches/:id', ah(async (req) => {
  await need(req);
  const s = await col('gsearches').findOneAndUpdate(
    { _id: String(req.params.id), workspaceId: req.ws, state: { $in: ['queued', 'running'] } },
    { $set: { state: 'stopped', step: '', doneAt: new Date() } },
    { returnDocument: 'after' },
  );
  if (!s) throw httpError(404, 'Nothing to stop');
  return searchDTO(s);
}));

const opts = (q) => ({ searchId: String(q.search || ''), q: String(q.q || '').slice(0, 100), filter: String(q.filter || 'all'), sort: String(q.sort || 'ads') });
r.get('/google-ads/leads', ah(async (req) => {
  await need(req);
  const rows = await leadRows(req.ws, opts(req.query));
  const size = 50;
  const page = Math.max(1, Number(req.query.page) || 1);
  return { total: rows.length, page, pages: Math.max(1, Math.ceil(rows.length / size)), rows: rows.slice((page - 1) * size, page * size) };
}));

const csvCell = (v) => {
  let s = Array.isArray(v) ? v.join(' | ') : v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '');
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // never a formula in Excel
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
r.get('/google-ads/leads.csv', ah(async (req, res) => {
  await need(req);
  const rows = await leadRows(req.ws, opts(req.query));
  const cols = [
    ['Advertiser', 'name'], ['Ads', 'totalAds'], ['Advertising now', (x) => (x.active ? 'yes' : 'no')], ['First ad', 'firstShown'], ['Last ad', 'lastShown'],
    ['Websites', 'websites'], ['Phones', 'phones'], ['Emails', 'emails'], ['WhatsApp', 'whatsapp'], ['Facebook', 'facebook'],
    ['Text ads', (x) => x.formats.text || 0], ['Image ads', (x) => x.formats.image || 0], ['Video ads', (x) => x.formats.video || 0],
    ['Keywords', 'keywords'], ['Google ad library', 'url'],
  ];
  const lines = [cols.map(([h]) => h).join(','), ...rows.map((x) => cols.map(([, k]) => csvCell(typeof k === 'function' ? k(x) : x[k])).join(','))];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="google-ads-leads-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(`﻿${lines.join('\n')}`);
}));

// admin: what the collector is doing
r.get('/admin/google-ads', ah(async (req) => {
  if (req.user?.role !== 'admin') throw httpError(403, 'Only an admin can do this');
  const [advertisers, active, sites, withContact, searches, running] = await Promise.all([
    col('gadvertisers').countDocuments({}),
    col('gadvertisers').countDocuments({ lastShown: { $gt: new Date(Date.now() - ACTIVE_DAYS * DAY) } }),
    col('gsites').countDocuments({ advertiserId: { $ne: null } }),
    col('gsites').countDocuments({ $or: [{ 'phones.0': { $exists: true } }, { 'emails.0': { $exists: true } }] }),
    col('gsearches').countDocuments({}),
    col('gsearches').find({ state: { $in: ['queued', 'running'] } }).sort({ createdAt: 1 }).toArray(),
  ]);
  return {
    advertisers, active, sites, withContact, searches,
    line: running.map((s) => ({ ...searchDTO(s), workspaceId: String(s.workspaceId) })),
    proxies: (await pool()).length,
    google: await loadState(),
  };
}));

export default r;
