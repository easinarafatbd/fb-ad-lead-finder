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
import ExcelJS from 'exceljs';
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

/** "https://www.Foodie.com/menu" → "foodie.com" */
export const normDomain = (s) =>
  String(s || '').trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split(/[/?#\s]/)[0].replace(/\.$/, '');
/** Does this search line look like a website (has a dot and an ending like .com / .com.bd)? */
export const isDomain = (s) => /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(normDomain(s)) && !/\s/.test(String(s).trim());

/**
 * Every advertiser whose ads (shown in Bangladesh) lead to this website — an agency, a brand selling there, or the
 * site's owner. Google answers 100 ads a page; `pages` pages at most.
 * → { total (Google's count, capped by Google), list: [{ id, name, ads, first, last, formats }] (most ads first), sample }
 */
export async function domainAds(domain, pages = 1, size = 100) {
  const by = new Map();
  let total = 0;
  let token;
  let sample = null;
  for (let p = 0; p < pages; p++) {
    const d = await gcall('SearchService/SearchCreatives', { 2: size, 3: { 12: { 1: domain, 2: true }, 8: [BD] }, 7: { 1: 1, 2: 39, 3: BD }, ...(token ? { 4: token } : {}) });
    if (p === 0) total = Number(d?.['4']) || 0;
    for (const c of d?.['1'] || []) {
      const id = String(c['1'] || '');
      if (!id) continue;
      sample ||= { advertiserId: id, creativeId: String(c['2'] || '') };
      const a = by.get(id) || { id, name: String(c['12'] || '').slice(0, 200), ads: 0, first: null, last: null, formats: { text: 0, image: 0, video: 0 } };
      a.ads++;
      const f = day(num(c['6']));
      const l = day(num(c['7']));
      if (f && (!a.first || f < a.first)) a.first = f;
      if (l && (!a.last || l > a.last)) a.last = l;
      if (FORMAT[c['4']]) a.formats[FORMAT[c['4']]]++;
      by.set(id, a);
    }
    token = d?.['2'];
    if (!token || (d?.['1'] || []).length < size) break;
  }
  const list = [...by.values()].sort((a, b) => b.ads - a.ads);
  return { total: Math.max(total, list.reduce((n, a) => n + a.ads, 0)), list, sample };
}

/** One ad's detail: the regions it ran in (with the last day per region) and the brand name Google shows, if any. */
export async function creativeDetail(advertiserId, creativeId) {
  const d = await gcall('LookupService/GetCreativeById', { 1: advertiserId, 2: creativeId, 5: { 1: 1, 2: 0, 3: BD } });
  const c = d?.['1'] || {};
  const ymd = (n) => (n ? `${String(n).slice(0, 4)}-${String(n).slice(4, 6)}-${String(n).slice(6, 8)}` : null);
  return {
    brand: String(c['22']?.['1'] || '').slice(0, 200),
    regions: (c['17'] || []).map((r) => ({ region: Number(r['1']) || null, lastDay: ymd(r['5']) })).filter((r) => r.region),
  };
}

/** The website's owner among the advertisers whose ads lead there: the name matches the domain, or there is only one. */
function guessOwner(domain, list) {
  const named = list.find((a) => looksLike(domain, a.name));
  if (named) return { ...named, how: 'name' };
  if (list.length === 1) return { ...list[0], how: 'only' };
  return null;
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
  // other social pages linked from the site (cheap: same HTML)
  const grab = (re, skip, url) => [...html.matchAll(re)].map((m) => m[1]).filter((h) => !skip.test(h)).map(url);
  const instagram = grab(/instagram\.com\/([A-Za-z0-9._]{2,60})/gi, /^(p|reel|reels|explore|accounts|stories|tv)$/i, (h) => `https://www.instagram.com/${h}`);
  const linkedin = grab(/linkedin\.com\/(company\/[A-Za-z0-9\-_%.]{2,80}|in\/[A-Za-z0-9\-_%.]{2,80})/gi, /^$/, (h) => `https://www.linkedin.com/${h}`);
  const youtube = grab(/youtube\.com\/((?:@|channel\/|c\/|user\/)[A-Za-z0-9\-_.]{2,80})/gi, /^$/, (h) => `https://www.youtube.com/${h}`);
  const tiktok = grab(/tiktok\.com\/(@[A-Za-z0-9._]{2,60})/gi, /^$/, (h) => `https://www.tiktok.com/${h}`);
  return { phones, emails: html.match(EMAIL_RE) || [], whatsapp, facebook, instagram, linkedin, youtube, tiktok };
}
export async function siteContacts(domain) {
  const out = { phones: [], emails: [], whatsapp: [], facebook: [], instagram: [], linkedin: [], youtube: [], tiktok: [] };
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
    ...Object.fromEntries(['instagram', 'linkedin', 'youtube', 'tiktok'].map((k) => [k, [...new Set(out[k].map((u) => u.toLowerCase()))].slice(0, 2)])),
    socialsV: 1, // read with the social-page extraction (older sites lack it → enrich reads them again)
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
    { $setOnInsert: { createdAt: new Date() }, $addToSet: { searchIds: job._id, ...(keyword ? { keywords: keyword } : {}), ...(job.projectId ? { projectIds: job.projectId } : {}) } },
    { upsert: true },
  );
  return r.upsertedCount ? 1 : 0;
}

const brief = (a) => ({ id: a.id, name: a.name, ads: a.ads, first: a.first, last: a.last, formats: a.formats });
/** Who advertises this website, saved on the site (fresh for SITE_FRESH_DAYS unless `force`). */
async function siteAdvertisers(domain, { pages = 1, force = false } = {}) {
  const site = await col('gsites').findOne({ _id: domain });
  const fresh = (d) => d && Date.now() - new Date(d).getTime() < (force ? DAY : SITE_FRESH_DAYS * DAY);
  if (fresh(site?.ownerCheckedAt) && site?.advertisers) return site;
  const r = await domainAds(domain, pages);
  const owner = guessOwner(domain, r.list);
  const set = {
    advertisers: r.list.slice(0, 30).map(brief), adsTotal: r.total,
    advertiserId: owner?.id || null, ownerName: owner?.name || '', ownerHow: owner?.how || '', ownerCheckedAt: new Date(),
  };
  // the brand name Google shows on the site's top ad (e.g. "Daraz DMCC") — only when asked for this site
  if (force && r.sample) Object.assign(set, await creativeDetail(r.sample.advertiserId, r.sample.creativeId).then((x) => ({ brandName: x.brand, regions: x.regions })).catch(() => ({})));
  // none in Bangladesh: does it advertise anywhere else? (one call — tells "no Google ads at all" from "not in BD")
  if (force && !r.list.length) {
    const g = await gcall('SearchService/SearchCreatives', { 2: 40, 3: { 12: { 1: domain, 2: true } }, 7: { 1: 1, 2: 39 } }).catch(() => null);
    set.adsElsewhere = g ? Math.max(Number(g['4']) || 0, (g['1'] || []).length) : null;
    set.elsewhereBy = [...new Set((g?.['1'] || []).map((c) => String(c['12'] || '')).filter(Boolean))].slice(0, 5);
  } else if (force) {
    set.adsElsewhere = null;
    set.elsewhereBy = [];
  }
  await col('gsites').updateOne({ _id: domain }, { $set: set }, { upsert: true });
  return { ...site, _id: domain, ...set };
}

async function linkSite(domain, advertiserId) {
  const site = await siteAdvertisers(domain);
  let owner = site.advertiserId || null;
  // the keyword's advertiser runs ads to this site, and no one else looks more like its owner
  if (advertiserId && !owner && (site.advertisers || []).some((a) => a.id === advertiserId)) owner = advertiserId;
  const fresh = (d) => d && Date.now() - new Date(d).getTime() < SITE_FRESH_DAYS * DAY;
  if (!owner || (advertiserId && owner !== advertiserId)) return null;
  if (!fresh(site?.contactsAt)) {
    const c = await siteContacts(domain);
    await col('gsites').updateOne({ _id: domain }, { $set: { ...c, contactsAt: new Date() } });
  }
  await col('gadvertisers').updateOne({ _id: owner }, { $addToSet: { domains: domain } });
  return owner;
}

/** what one line of the search found (the Search page shows it per line) */
async function addResult(job, res) {
  await col('gsearches').updateOne({ _id: job._id }, { $push: { results: { ...res, at: new Date() } } });
}

const SITE_ADVERTISERS_MAX = 10; // a website search takes in its 10 biggest advertisers as leads
/**
 * A website line: who advertises it in Bangladesh (all of them, most ads first), Google's brand name and regions,
 * the site's own phone / email / socials, and the advertisers' own ad facts. Returns the new leads.
 */
async function runSite(job, dm) {
  await setStep(job, { step: `Checking who advertises ${dm}`, 'cur.phase': 'google' });
  const site = await siteAdvertisers(dm, { pages: 3, force: true });
  await setStep(job, { step: `Reading ${dm}`, 'cur.phase': 'sites', 'cur.advertisers': (site.advertisers || []).length, 'cur.ads': site.adsTotal || 0 });
  const c = await siteContacts(dm);
  await col('gsites').updateOne({ _id: dm }, { $set: { ...c, contactsAt: new Date() } });
  if (site.advertiserId) await col('gadvertisers').updateOne({ _id: site.advertiserId }, { $addToSet: { domains: dm } }).catch(() => {});
  let added = 0;
  const top = (site.advertisers || []).slice(0, SITE_ADVERTISERS_MAX);
  for (const a of top) {
    await setStep(job, { step: `${dm}: checking ${a.name}`, 'cur.phase': 'google' });
    await saveAdvertiser({ id: a.id, name: a.name }, dm);
    await col('gadvertisers').updateOne({ _id: a.id }, { $addToSet: { adsFor: dm } });
    // the owner found by the website: its site is now known
    if (a.id === site.advertiserId) await col('gadvertisers').updateOne({ _id: a.id }, { $addToSet: { domains: dm } });
    added += await addLead(job, a.id, dm);
  }
  await addResult(job, {
    q: dm, type: 'site', advertisers: top.map((a) => a.id), adsTotal: site.adsTotal || 0, advertisersTotal: (site.advertisers || []).length,
    ownerId: site.advertiserId || null, opened: c.opened,
  });
  return added;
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
    const asSite = (job.types?.[i] || (isDomain(kw) ? 'site' : 'keyword')) === 'site';
    // the line being worked on now (the Search page's "Working now" board)
    await setStep(job, { cur: { i, q: asSite ? normDomain(kw) : kw, type: asSite ? 'site' : 'keyword', phase: 'google', startedAt: new Date(), advertisers: 0, sites: 0 } });
    try {
      if (asSite) {
        found += await runSite(job, normDomain(kw));
        rests = 0;
        await col('gsearches').updateOne({ _id: job._id }, { $set: { done: i + 1, found, updatedAt: new Date() } });
        continue;
      }
      await setStep(job, { step: `Searching “${kw}”`, 'cur.phase': 'google' });
      const { advertisers, domains } = await suggest(kw);
      await setStep(job, { 'cur.advertisers': advertisers.length, 'cur.sites': domains.length });
      for (const a of advertisers) {
        await saveAdvertiser(a, kw);
        found += await addLead(job, a.id, kw);
      }
      // websites: those that look like one of these advertisers, and every .bd website
      for (const dm of domains) {
        const match = advertisers.find((a) => looksLike(dm, a.name));
        if (!match && !/\.bd$/.test(dm)) continue;
        await setStep(job, { step: `Reading ${dm}`, 'cur.phase': 'sites' });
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
        await setStep(job, { step: `Finding the website of ${a.name}`, 'cur.phase': 'sites' });
        const own = await suggest(a.name);
        for (const dm of own.domains.filter((d) => looksLike(d, a.name)).slice(0, 2)) {
          if (await linkSite(dm, a.id)) break;
        }
      }
      await addResult(job, { q: kw, type: 'keyword', advertisers: advertisers.map((a) => a.id), domains });
      rests = 0;
    } catch (e) {
      if (!(e instanceof Blocked)) {
        await log('warn', `Google Ads: “${kw}” — ${e.message}`);
        await addResult(job, { q: asSite ? normDomain(kw) : kw, type: asSite ? 'site' : 'keyword', error: String(e.message).slice(0, 200) });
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
    // startDone / startFound: where this run began (a resumed search) — the dashboard's speed counts from there
    const job = await col('gsearches').findOneAndUpdate(
      { state: 'queued' },
      [{ $set: { state: 'running', startedAt: '$$NOW', step: 'Starting', startDone: { $ifNull: ['$done', 0] }, startFound: { $ifNull: ['$found', 0] } } }],
      { sort: { createdAt: 1 }, returnDocument: 'after' },
    );
    if (job) {
      await runJob(job).catch(async (e) => {
        await col('gsearches').updateOne({ _id: job._id }, { $set: { state: 'failed', error: String(e.message).slice(0, 300), step: '', doneAt: new Date() } });
        await log('warn', `Google Ads search failed: ${e.message}`);
      });
      return;
    }
    // nothing to search: read the websites of a project that asked for it (no Google calls)
    const p = await col('gprojects').findOneAndUpdate({ enrich: 'queued' }, { $set: { enrich: 'running', enrichStartedAt: new Date(), enrichDone: 0 } }, { sort: { enrichAskedAt: 1 }, returnDocument: 'after' });
    if (p) {
      await enrichProject(p).catch(async (e) => {
        await col('gprojects').updateOne({ _id: p._id }, { $set: { enrich: 'failed', enrichError: String(e.message).slice(0, 200) } });
      });
    }
  } finally {
    busy = false;
  }
}

// ---------------- enrich: read a project's websites again for phone / email / social pages ----------------
const ENRICH_MAX = 300;
async function enrichProject(p) {
  const gl = await col('gleads').find({ workspaceId: p.workspaceId, projectIds: p._id }, { projection: { advertiserId: 1 } }).toArray();
  const ads = await col('gadvertisers').find({ _id: { $in: gl.map((l) => l.advertiserId) } }, { projection: { domains: 1 } }).toArray();
  const domains = [...new Set(ads.flatMap((a) => a.domains || []))];
  // only sites never read with the social-page extraction, or read over a week ago
  const todo = await col('gsites')
    .find({ _id: { $in: domains }, $or: [{ socialsV: { $exists: false } }, { contactsAt: { $lt: new Date(Date.now() - 7 * DAY) } }] }, { projection: { _id: 1 } })
    .limit(ENRICH_MAX)
    .toArray();
  await col('gprojects').updateOne({ _id: p._id }, { $set: { enrichTotal: todo.length } });
  let done = 0;
  for (let i = 0; i < todo.length; i += 3) {
    const cur = await col('gprojects').findOne({ _id: p._id }, { projection: { enrich: 1 } });
    if (cur?.enrich !== 'running') return; // project deleted / stopped
    // a search waits: searches go first; this goes on later (sites read so far are skipped then)
    if (await col('gsearches').findOne({ state: 'queued' }, { projection: { _id: 1 } })) {
      await col('gprojects').updateOne({ _id: p._id }, { $set: { enrich: 'queued' } });
      return;
    }
    await Promise.all(
      todo.slice(i, i + 3).map(async ({ _id }) => {
        const c = await siteContacts(_id).catch(() => null);
        if (c) await col('gsites').updateOne({ _id }, { $set: { ...c, contactsAt: new Date() } });
      }),
    );
    done = Math.min(todo.length, i + 3);
    await col('gprojects').updateOne({ _id: p._id }, { $set: { enrichDone: done } });
  }
  await col('gprojects').updateOne({ _id: p._id }, { $set: { enrich: 'done', enrichedAt: new Date(), enrichDone: done } });
}

/** Engine start: a search that was running goes back in line and goes on where it stopped. */
export async function resetGoogleAds() {
  await col('gsearches').updateMany({ state: 'running' }, { $set: { state: 'queued' } });
  await col('gprojects').updateMany({ enrich: 'running' }, { $set: { enrich: 'queued' } });
  await adoptLooseSearches().catch((e) => log('warn', `Google Ads projects: ${e.message}`));
}
/**
 * Searches from before every search had a project: each gets its own project (named after it), and its leads go in.
 * Only adds — a search taken out of a project by hand (noProject) stays out.
 */
async function adoptLooseSearches() {
  const loose = await col('gsearches').find({ projectId: { $exists: false }, noProject: { $ne: true } }).sort({ createdAt: 1 }).limit(500).toArray();
  for (const s of loose) {
    const p = { _id: newId(), workspaceId: s.workspaceId, name: String(s.name || 'Search').slice(0, 80), createdAt: s.createdAt || new Date(), updatedAt: s.doneAt || s.createdAt || new Date(), auto: true };
    await col('gprojects').insertOne(p);
    await col('gsearches').updateOne({ _id: s._id }, { $set: { projectId: p._id } });
    await col('gleads').updateMany({ workspaceId: s.workspaceId, searchIds: s._id }, { $addToSet: { projectIds: p._id } });
  }
  if (loose.length) await log('info', `Google Ads: ${loose.length} earlier searches got their own project`);
}
export async function ensureGoogleAdsIndexes() {
  await Promise.all([
    col('gleads').createIndex({ workspaceId: 1, advertiserId: 1 }, { unique: true }),
    col('gleads').createIndex({ workspaceId: 1, createdAt: -1 }),
    col('gleads').createIndex({ workspaceId: 1, projectIds: 1 }),
    col('gsearches').createIndex({ workspaceId: 1, createdAt: -1 }),
    col('gsearches').createIndex({ state: 1, createdAt: 1 }),
    col('gprojects').createIndex({ workspaceId: 1, createdAt: -1 }),
    col('gprojects').createIndex({ enrich: 1 }),
  ]);
}

// ---------------- the account's leads ----------------
const ACTIVE_DAYS = 7;
const isActive = (a) => !!a?.lastShown && Date.now() - new Date(a.lastShown).getTime() < ACTIVE_DAYS * DAY;

const hasContact = (r) => r.phones.length > 0 || r.emails.length > 0 || r.whatsapp.length > 0;
const SOCIAL = ['facebook', 'instagram', 'linkedin', 'youtube', 'tiktok'];

/** Every lead of the account (optionally one search / one project), joined with the shared advertiser and site facts. */
async function baseRows(ws, { searchId = '', projectId = '' } = {}) {
  const gl = await col('gleads')
    .find({ workspaceId: ws, ...(searchId ? { searchIds: searchId } : {}), ...(projectId ? { projectIds: projectId } : {}) })
    .sort({ createdAt: -1 })
    .limit(20000)
    .toArray();
  const ads = new Map((await col('gadvertisers').find({ _id: { $in: gl.map((l) => l.advertiserId) } }).toArray()).map((a) => [a._id, a]));
  const domains = [...new Set([...ads.values()].flatMap((a) => a.domains || []))];
  const sites = new Map((await col('gsites').find({ _id: { $in: domains } }).toArray()).map((s) => [s._id, s]));
  return gl
    .map((l) => {
      const a = ads.get(l.advertiserId);
      if (!a) return null;
      const ss = (a.domains || []).map((d) => sites.get(d)).filter(Boolean);
      const all = (k) => [...new Set(ss.flatMap((s) => s[k] || []))];
      return {
        id: a._id, name: a.name, url: transparencyUrl(a._id), region: a.cc || '',
        totalAds: a.totalAds ?? a.adsMax ?? 0, adsMin: a.adsMin ?? null, adsMax: a.adsMax ?? null,
        active: isActive(a), firstShown: a.firstShown || null, lastShown: a.lastShown || null, checkedAt: a.checkedAt || null,
        formats: a.formats || {}, samples: (a.samples || []).slice(0, 6),
        websites: a.domains || [], phones: all('phones'), emails: all('emails'), whatsapp: all('whatsapp'),
        ...Object.fromEntries(SOCIAL.map((k) => [k, all(k)])),
        sitesReadAt: ss.map((s) => s.contactsAt).filter(Boolean).sort().pop() || null,
        adsFor: (a.adsFor || []).filter((d) => !(a.domains || []).includes(d)), // websites its ads lead to that are not its own
        keywords: l.keywords || [], searchIds: l.searchIds || [], projectIds: l.projectIds || [], addedAt: l.createdAt,
      };
    })
    .filter(Boolean);
}

const yes = (v) => v === 'yes' || v === '1' || v === 'true';
const FOUND_DAYS = { '1': 1, '7': 7, '30': 30, '90': 90 };
/**
 * The account's leads with the Leads-page filters:
 *   q, region, website (yes|no), contact (yes|no), active (yes|no), format (video|image|text),
 *   found (1|7|30|90 days) or from / to (YYYY-MM-DD, the day it was found), search, project, sort, dir
 * filter (all|active|contact|website) is the older single filter — still understood.
 */
export async function leadRows(ws, o = {}) {
  let rows = await baseRows(ws, o);
  return applyFilters(rows, o);
}
function applyFilters(rows, o, skip = []) {
  const needle = String(o.q || '').trim().toLowerCase();
  const f = { ...o };
  if (f.filter === 'active') f.active = 'yes';
  if (f.filter === 'contact') f.contact = 'yes';
  if (f.filter === 'website') f.website = 'yes';
  const on = (k) => f[k] && !skip.includes(k);
  if (needle) rows = rows.filter((r) => [r.name, ...r.websites, ...r.keywords, ...r.phones, ...r.emails, ...r.whatsapp].some((x) => String(x).toLowerCase().includes(needle)));
  if (on('keyword')) rows = rows.filter((r) => r.keywords.includes(f.keyword)); // one folder: found by this keyword / website
  if (on('region')) rows = rows.filter((r) => r.region === f.region);
  if (on('website')) rows = rows.filter((r) => !!r.websites.length === yes(f.website));
  if (on('contact')) rows = rows.filter((r) => hasContact(r) === yes(f.contact));
  if (on('active')) rows = rows.filter((r) => r.active === yes(f.active));
  if (on('format')) rows = rows.filter((r) => (r.formats?.[f.format] || 0) > 0);
  const since = FOUND_DAYS[f.found] ? Date.now() - FOUND_DAYS[f.found] * DAY : /^\d{4}-\d{2}-\d{2}$/.test(f.from || '') ? Date.parse(`${f.from}T00:00:00Z`) : null;
  const until = /^\d{4}-\d{2}-\d{2}$/.test(f.to || '') ? Date.parse(`${f.to}T00:00:00Z`) + DAY : null;
  if (since) rows = rows.filter((r) => new Date(r.addedAt).getTime() >= since);
  if (until) rows = rows.filter((r) => new Date(r.addedAt).getTime() < until);
  // ascending comparators; dir picks the way (default: names A→Z, everything else most / newest first)
  const t = (d) => new Date(d || 0).getTime();
  const by = {
    ads: (a, b) => a.totalAds - b.totalAds,
    recent: (a, b) => t(a.lastShown) - t(b.lastShown),
    first: (a, b) => t(a.firstShown) - t(b.firstShown),
    added: (a, b) => t(a.addedAt) - t(b.addedAt),
    name: (a, b) => a.name.localeCompare(b.name),
  };
  const sort = by[f.sort] ? f.sort : 'ads';
  const dir = f.dir === 'asc' || f.dir === 'desc' ? f.dir : sort === 'name' ? 'asc' : 'desc';
  return [...rows].sort((a, b) => (dir === 'asc' ? 1 : -1) * by[sort](a, b));
}

const summarize = (rows) => ({
  leads: rows.length,
  active: rows.filter((r) => r.active).length,
  website: rows.filter((r) => r.websites.length).length,
  contact: rows.filter(hasContact).length,
  phone: rows.filter((r) => r.phones.length || r.whatsapp.length).length,
  email: rows.filter((r) => r.emails.length).length,
  ads: rows.reduce((n, r) => n + (r.totalAds || 0), 0),
});
async function counts(ws) {
  return summarize(await baseRows(ws));
}

const searchDTO = (s) => ({
  id: s._id, name: s.name, keywords: s.keywords, types: s.keywords.map((k, i) => s.types?.[i] || 'keyword'), total: s.keywords.length, done: s.done || 0, found: s.found || 0,
  state: s.state, step: s.step || '', error: s.error || '', createdAt: s.createdAt, startedAt: s.startedAt || null, doneAt: s.doneAt || null,
  projectId: s.projectId || null, ...speedOf(s),
});
/** keywords per hour and advertisers per hour of the current run, and the minutes still to go */
function speedOf(s) {
  if (s.state !== 'running' || !s.startedAt) return {};
  const hours = (Date.now() - new Date(s.startedAt).getTime()) / 3600e3;
  const kw = (s.done || 0) - (s.startDone || 0);
  const found = (s.found || 0) - (s.startFound || 0);
  if (hours < 1 / 60 || kw < 1) return { kwPerHour: null, leadsPerHour: null, etaMin: null };
  const kwPerHour = kw / hours;
  return { kwPerHour: Math.round(kwPerHour), leadsPerHour: Math.round(found / hours), etaMin: Math.round(((s.keywords.length - (s.done || 0)) / kwPerHour) * 60) };
}
const projectDTO = (p, extra = {}) => ({
  id: p._id, name: p.name, note: p.note || '', createdAt: p.createdAt, updatedAt: p.updatedAt || p.createdAt,
  enrich: p.enrich || '', enrichDone: p.enrichDone || 0, enrichTotal: p.enrichTotal || 0, enrichedAt: p.enrichedAt || null,
  ...extra,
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
  // items: [{ q, type: 'keyword' | 'site' }] — or keywords: a list / text (each line's type is guessed: a dot = website)
  const rawItems = Array.isArray(req.body?.items)
    ? req.body.items.map((x) => ({ q: x?.q, type: x?.type }))
    : (Array.isArray(req.body?.keywords) ? req.body.keywords : String(req.body?.keywords || '').split(/[\n,]+/)).map((q) => ({ q }));
  const seen = new Set();
  const items = [];
  for (const x of rawItems) {
    const type = x.type === 'site' || x.type === 'keyword' ? x.type : isDomain(x.q) ? 'site' : 'keyword';
    const q = type === 'site' ? normDomain(x.q).slice(0, 100) : String(x.q || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 60);
    if (q.length < 2 || (type === 'site' && !isDomain(q)) || seen.has(`${type}:${q}`)) continue;
    seen.add(`${type}:${q}`);
    items.push({ q, type });
  }
  const keywords = items.map((x) => x.q);
  const types = items.map((x) => x.type);
  if (!keywords.length) throw httpError(400, 'Type at least one keyword or website');
  if (keywords.length > MAX_KEYWORDS) throw httpError(400, `At most ${MAX_KEYWORDS} keywords and websites in one search`);
  const team = req.user.role === 'admin' || (await isTeamWorkspace(req.ws));
  if (!team) {
    const today = await col('gsearches').countDocuments({ workspaceId: req.ws, createdAt: { $gt: new Date(Date.now() - DAY) } });
    if (today >= 5) throw httpError(429, 'You can start 5 Google searches a day — try again tomorrow');
  }
  if (await col('gsearches').findOne({ workspaceId: req.ws, state: { $in: ['queued', 'running'] } })) throw httpError(409, 'A Google search is already running — wait for it or stop it first');
  // a project: an existing one of this account, or a new one by name
  let projectId = null;
  if (req.body?.projectId) {
    const p = await col('gprojects').findOne({ _id: String(req.body.projectId), workspaceId: req.ws }, { projection: { _id: 1 } });
    if (!p) throw httpError(404, 'Project not found');
    projectId = p._id;
  }
  const name = String(req.body?.name || '').trim().slice(0, 80) || keywords.slice(0, 3).join(', ') + (keywords.length > 3 ? ` +${keywords.length - 3}` : '');
  // no project chosen: the search gets its own (like FB searches) — named as asked, or after the search
  if (!projectId) projectId = (await createProject(req.ws, String(req.body?.projectName || '').trim() || name))._id;
  const doc = {
    _id: newId(),
    workspaceId: req.ws, userId: req.user._id, name,
    keywords, types, done: 0, found: 0, state: 'queued', createdAt: new Date(), ...(projectId ? { projectId } : {}),
  };
  await col('gsearches').insertOne(doc);
  if (projectId) await col('gprojects').updateOne({ _id: projectId }, { $set: { updatedAt: new Date() } });
  return searchDTO(doc);
}));

// what each line of a search found: keyword → its advertisers and the websites Google suggested;
// website → who advertises it (all, with their ads to it), Google's brand name and regions, the site's contacts
r.get('/google-ads/searches/:id/results', ah(async (req) => {
  await need(req);
  const s = await col('gsearches').findOne({ _id: String(req.params.id), workspaceId: req.ws });
  if (!s) throw httpError(404, 'Search not found');
  const rows = new Map((await baseRows(req.ws, { searchId: s._id })).map((x) => [x.id, x]));
  const siteIds = (s.results || []).filter((x) => x.type === 'site').map((x) => x.q);
  const sites = new Map((await col('gsites').find({ _id: { $in: siteIds } }).toArray()).map((x) => [x._id, x]));
  const pick = (o, ks) => Object.fromEntries(ks.map((k) => [k, o?.[k] || []]));
  return {
    search: searchDTO(s),
    results: (s.results || []).map((x) => {
      const out = { q: x.q, type: x.type, at: x.at, error: x.error || '', advertisers: (x.advertisers || []).map((id) => rows.get(id)).filter(Boolean) };
      if (x.type === 'keyword') return { ...out, domains: x.domains || [] };
      const site = sites.get(x.q) || {};
      return {
        ...out,
        site: {
          domain: x.q, opened: !!x.opened, adsTotal: site.adsTotal || x.adsTotal || 0, brandName: site.brandName || '',
          regions: site.regions || [], ownerId: site.advertiserId || null, ownerName: site.ownerName || '', ownerHow: site.ownerHow || '',
          everyone: site.advertisers || [], // every advertiser on the site (up to 30), with their ads to it
          adsElsewhere: site.adsElsewhere ?? null, elsewhereBy: site.elsewhereBy || [],
          ...pick(site, ['phones', 'emails', 'whatsapp', 'facebook', 'instagram', 'linkedin', 'youtube', 'tiktok']),
          contactsAt: site.contactsAt || null,
        },
      };
    }),
  };
}));

// the Search page's board: every line (keyword / website) of the account's searches by where it is —
// waiting · searching Google · reading websites · done (last 6 hours) — and the searches as batches with each line's state
const DONE_HOURS = 6;
r.get('/google-ads/board', ah(async (req) => {
  await need(req);
  const ws = req.ws;
  const [searches, rows, line] = await Promise.all([
    col('gsearches').find({ workspaceId: ws }).sort({ createdAt: -1 }).limit(40).toArray(),
    baseRows(ws),
    col('gsearches').find({ state: { $in: ['queued', 'running'] } }, { projection: { _id: 1, workspaceId: 1 } }).sort({ createdAt: 1 }).toArray(),
  ]);
  const byId = new Map(rows.map((x) => [x.id, x]));
  const projects = new Map((await col('gprojects').find({ workspaceId: ws }, { projection: { name: 1 } }).toArray()).map((p) => [p._id, p.name]));
  const countOf = (ids = []) => {
    const rs = ids.map((id) => byId.get(id)).filter(Boolean);
    return { advertisers: rs.length, websites: rs.filter((x) => x.websites.length).length, contacts: rs.filter(hasContact).length, active: rs.filter((x) => x.active).length, ads: rs.reduce((n, x) => n + (x.totalAds || 0), 0) };
  };
  const typeOf = (s, i) => s.types?.[i] || (isDomain(s.keywords[i]) ? 'site' : 'keyword');
  const base = (s) => ({ searchId: s._id, searchName: s.name, projectId: s.projectId || null, projectName: projects.get(s.projectId) || '' });
  const waiting = [];
  const working = [];
  const live = searches.filter(isLiveS).reverse(); // oldest first = the order they run
  for (const s of live) {
    const place = line.findIndex((x) => x._id === s._id);
    for (let i = s.done || 0; i < s.keywords.length; i++) {
      const cur = s.state === 'running' && s.cur?.i === i ? s.cur : null;
      const item = { ...base(s), i, q: s.keywords[i], type: typeOf(s, i), addedAt: s.createdAt };
      if (cur) working.push({ ...item, phase: cur.phase || 'google', step: s.step || '', startedAt: cur.startedAt, advertisers: cur.advertisers || 0, sites: cur.sites || 0, ads: cur.ads || 0 });
      else waiting.push({ ...item, place: s.state === 'queued' ? place : 0 });
    }
  }
  const since = Date.now() - DONE_HOURS * 3600e3;
  const done = searches
    .flatMap((s) => (s.results || []).filter((x) => new Date(x.at).getTime() > since).map((x) => ({ ...base(s), q: x.q, type: x.type, at: x.at, error: x.error || '', ...countOf(x.advertisers), siteAds: x.adsTotal ?? null, siteAdvertisers: x.advertisersTotal ?? null })))
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 40);
  const batches = searches.slice(0, 21).map((s) => {
    const res = new Map((s.results || []).map((x) => [`${x.type}:${x.q}`, x]));
    const lines = s.keywords.map((q, i) => {
      const type = typeOf(s, i);
      const x = res.get(`${type}:${type === 'site' ? normDomain(q) : q}`);
      const status = x ? (x.error ? 'failed' : 'done') : s.state === 'running' && s.cur?.i === i ? 'running' : isLiveS(s) && i >= (s.done || 0) ? 'waiting' : i < (s.done || 0) && !s.results?.length ? 'done' : 'skipped';
      return { q, type, status, advertisers: x?.advertisers?.length ?? null };
    });
    return { ...searchDTO(s), projectName: projects.get(s.projectId) || '', lines, counts: { done: lines.filter((l) => l.status === 'done').length, running: lines.filter((l) => l.status === 'running').length, waiting: lines.filter((l) => l.status === 'waiting').length, failed: lines.filter((l) => l.status === 'failed').length } };
  });
  return {
    waiting, working, done, batches,
    stats: { inProgress: waiting.length + working.length, inLine: line.length, othersAhead: line.filter((x) => String(x.workspaceId) !== String(ws)).length },
    resting: (await loadState()).resting,
  };
}));
function isLiveS(s) {
  return s.state === 'running' || s.state === 'queued';
}

// put a search (and the leads it found) into a project — or take it out (projectId: null)
r.patch('/google-ads/searches/:id', ah(async (req) => {
  await need(req);
  const s = await col('gsearches').findOne({ _id: String(req.params.id), workspaceId: req.ws });
  if (!s) throw httpError(404, 'Search not found');
  const to = req.body?.projectId ? String(req.body.projectId) : null;
  if (to && !(await col('gprojects').findOne({ _id: to, workspaceId: req.ws }, { projection: { _id: 1 } }))) throw httpError(404, 'Project not found');
  if (s.projectId && s.projectId !== to) {
    // leaving a project: its leads leave it too, unless another search of that project also found them
    const others = (await col('gsearches').find({ workspaceId: req.ws, projectId: s.projectId, _id: { $ne: s._id } }, { projection: { _id: 1 } }).toArray()).map((x) => x._id);
    await col('gleads').updateMany({ workspaceId: req.ws, searchIds: s._id, ...(others.length ? { searchIds: { $eq: s._id, $nin: others } } : {}) }, { $pull: { projectIds: s.projectId } });
  }
  if (to) await col('gleads').updateMany({ workspaceId: req.ws, searchIds: s._id }, { $addToSet: { projectIds: to } });
  await col('gsearches').updateOne({ _id: s._id }, to ? { $set: { projectId: to }, $unset: { noProject: '' } } : { $unset: { projectId: '' }, $set: { noProject: true } });
  return searchDTO({ ...s, projectId: to });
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

const str = (v, n = 40) => String(v ?? '').slice(0, n);
const opts = (q) => ({
  searchId: str(q.search), projectId: str(q.project), q: str(q.q, 100), filter: str(q.filter), sort: str(q.sort || 'ads'), dir: str(q.dir),
  region: str(q.region, 8), website: str(q.website, 4), contact: str(q.contact, 4), active: str(q.active, 4), format: str(q.format, 8),
  found: str(q.found, 4), from: str(q.from, 10), to: str(q.to, 10), keyword: str(q.keyword, 100),
});
r.get('/google-ads/leads', ah(async (req) => {
  await need(req);
  const o = opts(req.query);
  const base = await baseRows(req.ws, o);
  const rows = applyFilters(base, o);
  const size = Math.min(100, Math.max(10, Number(req.query.size) || 50));
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.min(pages, Math.max(1, Number(req.query.page) || 1));
  // the chip counts: how many would show with that chip on (the other filters kept)
  const chip = (k, v) => applyFilters(base, { ...o, [k]: v }, []).length;
  return {
    total: rows.length, all: base.length, page, pages, size,
    rows: rows.slice((page - 1) * size, page * size),
    facets: {
      website: chip('website', 'yes'), contact: chip('contact', 'yes'), active: chip('active', 'yes'), noContact: chip('contact', 'no'),
      regions: Object.entries(base.reduce((m, x) => ((m[x.region || '?'] = (m[x.region || '?'] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1]),
    },
  };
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
    ['Instagram', 'instagram'], ['LinkedIn', 'linkedin'], ['YouTube', 'youtube'], ['TikTok', 'tiktok'],
    ['Text ads', (x) => x.formats.text || 0], ['Image ads', (x) => x.formats.image || 0], ['Video ads', (x) => x.formats.video || 0],
    ['Region', 'region'], ['Keywords', 'keywords'], ['Found on', (x) => (x.addedAt ? new Date(x.addedAt) : '')], ['Google ad library', 'url'],
  ];
  const lines = [cols.map(([h]) => h).join(','), ...rows.map((x) => cols.map(([, k]) => csvCell(typeof k === 'function' ? k(x) : x[k])).join(','))];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="google-ads-leads-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(`﻿${lines.join('\n')}`);
}));

// ---------------- the sheet view (like a project sheet of the FB part) and its Excel file ----------------
//   [header, width px, value of a row, 'link' | 'num' | '']
const ymd = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
const first = (a) => (a && a.length ? a[0] : '');
const join = (a) => (a || []).join(', ');
const SHEET_COLS = [
  ['Advertiser', 230, (x) => x.name, ''],
  ['Website', 200, (x) => (x.websites[0] ? `https://${x.websites[0]}` : ''), 'link'],
  ['Phone', 160, (x) => join(x.phones), ''],
  ['WhatsApp', 140, (x) => join(x.whatsapp), ''],
  ['Email', 220, (x) => join(x.emails), ''],
  ['Facebook', 230, (x) => first(x.facebook), 'link'],
  ['Instagram', 210, (x) => first(x.instagram), 'link'],
  ['LinkedIn', 210, (x) => first(x.linkedin), 'link'],
  ['YouTube', 210, (x) => first(x.youtube), 'link'],
  ['TikTok', 170, (x) => first(x.tiktok), 'link'],
  ['Google Ads', 80, (x) => x.totalAds || 0, 'num'],
  ['Advertising now', 110, (x) => (x.active ? 'Yes' : 'No'), ''],
  ['First ad', 95, (x) => ymd(x.firstShown), ''],
  ['Last ad', 95, (x) => ymd(x.lastShown), ''],
  ['Video ads', 75, (x) => x.formats?.video || 0, 'num'],
  ['Image ads', 75, (x) => x.formats?.image || 0, 'num'],
  ['Text ads', 70, (x) => x.formats?.text || 0, 'num'],
  ['Other websites', 180, (x) => join(x.websites.slice(1)), ''],
  ['Also advertises', 180, (x) => join(x.adsFor), ''],
  ['Region', 70, (x) => x.region || '', ''],
  ['Found by', 200, (x) => join(x.keywords), ''],
  ['Found on', 95, (x) => ymd(x.addedAt), ''],
  ['Google ad library', 300, (x) => x.url, 'link'],
  ['Advertiser ID', 210, (x) => x.id, ''],
];
const HEAD = { bl: 1, bg: '#eef2ff', fc: '#3730a3' };
const cellOf = (v) => (typeof v === 'number' ? { v, m: String(v), ct: { fa: 'General', t: 'n' } } : { v: String(v), m: String(v), ct: { fa: '@', t: 's' } });

/** what a sheet shows: a project, one of its folders (keyword / website), one search, or all leads */
async function sheetScope(req) {
  const o = { ...opts(req.query), sort: String(req.query.sort || 'ads') };
  let title = 'All Google Ads leads';
  const path = [];
  if (o.projectId) {
    const p = await col('gprojects').findOne({ _id: o.projectId, workspaceId: req.ws }, { projection: { name: 1 } });
    if (!p) throw httpError(404, 'Project not found');
    path.push({ name: p.name, to: `/google-ads/projects/${p._id}` });
    title = o.keyword ? o.keyword : `${p.name} — all advertisers`;
  } else if (o.keyword) title = o.keyword;
  return { o, title, path };
}

r.get('/google-ads/sheet', ah(async (req) => {
  await need(req);
  const { o, title, path } = await sheetScope(req);
  const rows = await leadRows(req.ws, o);
  const celldata = SHEET_COLS.map(([h], c) => ({ r: 0, c, v: { ...cellOf(h), ...HEAD } }));
  const hyperlink = {};
  rows.forEach((x, i) => {
    SHEET_COLS.forEach(([, , get, type], c) => {
      const v = get(x);
      if (v === '' || v == null) return;
      const cell = { r: i + 1, c, v: cellOf(v) };
      if (type === 'link' && /^https?:\/\//.test(v)) {
        cell.v = { ...cell.v, fc: '#2563eb', un: 1 };
        hyperlink[`${i + 1}_${c}`] = { linkType: 'webpage', linkAddress: v };
      }
      celldata.push(cell);
    });
  });
  return {
    title, path, count: rows.length,
    sheet: {
      name: title.slice(0, 30), id: 'ga', order: 0, status: 1, celldata, hyperlink, frozen: { type: 'row' },
      config: { columnlen: Object.fromEntries(SHEET_COLS.map(([, w], c) => [c, w])) },
      row: Math.max(100, rows.length + 20), column: SHEET_COLS.length + 2,
    },
  };
}));

r.get('/google-ads/sheet.xlsx', ah(async (req, res) => {
  await need(req);
  const { o, title } = await sheetScope(req);
  const rows = await leadRows(req.ws, o);
  const safe = title.replace(/[^\w\- ]+/g, ' ').trim().slice(0, 60) || 'google-ads';
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${safe}.xlsx"`);
  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: res, useStyles: true });
  const ws = wb.addWorksheet(safe.slice(0, 30), { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = SHEET_COLS.map(([, w]) => ({ width: Math.max(8, Math.round(w / 7)) }));
  const head = ws.addRow(SHEET_COLS.map(([h]) => h));
  head.font = { bold: true, color: { argb: 'FF3730A3' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF2FF' } };
  head.commit();
  for (const x of rows) {
    const row = ws.addRow(SHEET_COLS.map(([, , get, type]) => {
      const v = get(x);
      if (typeof v === 'string' && /^[=+\-@]/.test(v)) return `'${v}`; // never a formula
      return type === 'link' && /^https?:\/\//.test(v) ? { text: v, hyperlink: v } : v;
    }));
    row.commit();
  }
  await wb.commit();
}));

// ---------------- the plugin's dashboard ----------------
r.get('/google-ads/overview', ah(async (req) => {
  await need(req);
  const ws = req.ws;
  const since14 = new Date(Date.now() - 14 * DAY);
  const [rows, live, recentSearches, line, perDay, newest, projects, google] = await Promise.all([
    baseRows(ws),
    col('gsearches').find({ workspaceId: ws, state: { $in: ['queued', 'running'] } }).sort({ createdAt: 1 }).toArray(),
    col('gsearches').find({ workspaceId: ws }).sort({ createdAt: -1 }).limit(12).toArray(),
    col('gsearches').find({ state: { $in: ['queued', 'running'] } }, { projection: { _id: 1, state: 1, createdAt: 1 } }).sort({ createdAt: 1 }).toArray(),
    col('gleads').aggregate([
      { $match: { workspaceId: ws, createdAt: { $gte: since14 } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 } } },
    ]).toArray(),
    col('gleads').find({ workspaceId: ws }).sort({ createdAt: -1 }).limit(25).toArray(),
    col('gprojects').find({ workspaceId: ws }).sort({ updatedAt: -1, createdAt: -1 }).limit(5).toArray(),
    loadState(),
  ]);
  const byId = new Map(rows.map((x) => [x.id, x]));
  const c = summarize(rows);
  const sites = new Set(rows.flatMap((x) => x.websites)).size;
  const days = Object.fromEntries(perDay.map((d) => [d._id, d.n]));
  // the live feed: leads as they were found, and searches starting / ending
  const activity = [
    ...newest.map((l) => {
      const a = byId.get(l.advertiserId);
      return { kind: 'lead', at: l.createdAt, id: l.advertiserId, name: a?.name || l.advertiserId, keyword: (l.keywords || []).slice(-1)[0] || '', website: a?.websites?.[0] || '', contact: a ? hasContact(a) : false, ads: a?.totalAds || 0 };
    }),
    ...recentSearches.flatMap((s) => [
      s.startedAt && { kind: 'start', at: s.startedAt, name: s.name, id: s._id },
      s.doneAt && { kind: s.state, at: s.doneAt, name: s.name, id: s._id, found: s.found || 0, error: s.error || '' },
    ]).filter(Boolean),
  ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 30);
  return {
    counts: { ...c, sites, today: rows.filter((x) => Date.now() - new Date(x.addedAt).getTime() < DAY).length, week: rows.filter((x) => Date.now() - new Date(x.addedAt).getTime() < 7 * DAY).length },
    running: live.map((s) => ({ ...searchDTO(s), place: s.state === 'queued' ? line.findIndex((x) => x._id === s._id) : 0 })),
    inLine: line.length,
    engineBusy: line.some((x) => x.state === 'running'),
    searches: recentSearches.map(searchDTO),
    perDay: Array.from({ length: 14 }, (_, i) => {
      const d = new Date(Date.now() - (13 - i) * DAY).toISOString().slice(0, 10);
      return { day: d, n: days[d] || 0 };
    }),
    top: [...rows].sort((a, b) => b.totalAds - a.totalAds).slice(0, 5).map((x) => ({ id: x.id, name: x.name, totalAds: x.totalAds, active: x.active, website: x.websites[0] || '', url: x.url })),
    activity,
    projects: projects.map((p) => projectDTO(p, { leads: rows.filter((x) => x.projectIds.includes(p._id)).length })),
    google: { resting: google.resting, requestsToday: google.requestsToday, blockedToday: google.blockedToday },
  };
}));

// ---------------- projects: searches grouped, with everything found for each advertiser ----------------
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
async function createProject(ws, name) {
  const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!clean) throw httpError(400, 'Give the project a name');
  if ((await col('gprojects').countDocuments({ workspaceId: ws })) >= 200) throw httpError(400, 'At most 200 projects');
  const doc = { _id: newId(), workspaceId: ws, name: clean, createdAt: new Date(), updatedAt: new Date() };
  await col('gprojects').insertOne(doc);
  return doc;
}
async function ownProject(req) {
  const p = await col('gprojects').findOne({ _id: String(req.params.id), workspaceId: req.ws });
  if (!p) throw httpError(404, 'Project not found');
  return p;
}

r.get('/google-ads/projects', ah(async (req) => {
  await need(req);
  const [projects, searches, rows] = await Promise.all([
    col('gprojects').find({ workspaceId: req.ws }).sort({ updatedAt: -1, createdAt: -1 }).limit(200).toArray(),
    col('gsearches').find({ workspaceId: req.ws }).sort({ createdAt: -1 }).limit(500).toArray(),
    baseRows(req.ws),
  ]);
  return {
    projects: projects.map((p) => {
      const mine = rows.filter((x) => x.projectIds.includes(p._id));
      const ss = searches.filter((s) => s.projectId === p._id);
      return projectDTO(p, {
        ...summarize(mine), sites: new Set(mine.flatMap((x) => x.websites)).size,
        searches: ss.length, keywords: new Set(ss.flatMap((s) => s.keywords)).size,
        running: ss.some((s) => s.state === 'running' || s.state === 'queued'),
        lastFoundAt: mine.reduce((m, x) => (!m || new Date(x.addedAt) > new Date(m) ? x.addedAt : m), null),
      });
    }),
    // searches not in any project yet (to add to one)
    loose: searches.filter((s) => !s.projectId).slice(0, 50).map(searchDTO),
  };
}));

r.post('/google-ads/projects', ah(async (req) => {
  await need(req);
  return projectDTO(await createProject(req.ws, req.body?.name));
}));

r.get('/google-ads/projects/:id', ah(async (req) => {
  await need(req);
  const p = await ownProject(req);
  const o = { ...opts(req.query), projectId: p._id };
  const [base, searches] = await Promise.all([baseRows(req.ws, { projectId: p._id }), col('gsearches').find({ workspaceId: req.ws, projectId: p._id }).sort({ createdAt: -1 }).toArray()]);
  const rows = applyFilters(base, o);
  const size = 25;
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.min(pages, Math.max(1, Number(req.query.page) || 1));
  // folders: one per keyword / website of the project's searches, with what it found
  const lineOf = new Map();
  for (const s of [...searches].reverse()) {
    s.keywords.forEach((q, i) => {
      const type = s.types?.[i] || (isDomain(q) ? 'site' : 'keyword');
      const key = type === 'site' ? normDomain(q) : q;
      const res = (s.results || []).find((x) => x.q === key && x.type === type);
      const prev = lineOf.get(key);
      const status = res ? (res.error ? 'failed' : 'done') : s.state === 'running' && s.cur?.i === i ? 'running' : isLiveS(s) ? 'waiting' : s.state === 'done' && !s.results?.length ? 'done' : prev?.status || 'skipped';
      lineOf.set(key, { q: key, type, status: prev?.status === 'done' && status !== 'running' ? 'done' : status, searchedAt: res?.at || prev?.searchedAt || null, siteAds: res?.adsTotal ?? prev?.siteAds ?? null });
    });
  }
  const folders = [...lineOf.values()].map((l) => {
    const rs = base.filter((x) => x.keywords.includes(l.q));
    return { ...l, ...summarize(rs), lastFoundAt: rs.reduce((m, x) => (!m || new Date(x.addedAt) > new Date(m) ? x.addedAt : m), null) };
  });
  return {
    folders,
    project: projectDTO(p, { ...summarize(base), sites: new Set(base.flatMap((x) => x.websites)).size, keywords: [...new Set(searches.flatMap((s) => s.keywords))] }),
    searches: searches.map(searchDTO),
    total: rows.length, page, pages, rows: rows.slice((page - 1) * size, page * size),
  };
}));

r.patch('/google-ads/projects/:id', ah(async (req) => {
  await need(req);
  const p = await ownProject(req);
  const set = { updatedAt: new Date() };
  if (req.body?.name != null) {
    const name = String(req.body.name).trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!name) throw httpError(400, 'Give the project a name');
    set.name = name;
  }
  if (req.body?.note != null) set.note = String(req.body.note).slice(0, 1000);
  await col('gprojects').updateOne({ _id: p._id }, { $set: set });
  return projectDTO({ ...p, ...set });
}));

// delete the project only — its searches and leads stay (in Leads)
r.delete('/google-ads/projects/:id', ah(async (req) => {
  await need(req);
  const p = await ownProject(req);
  await col('gprojects').deleteOne({ _id: p._id });
  await col('gsearches').updateMany({ workspaceId: req.ws, projectId: p._id }, { $unset: { projectId: '' }, $set: { noProject: true } });
  await col('gleads').updateMany({ workspaceId: req.ws, projectIds: p._id }, { $pull: { projectIds: p._id } });
  return { ok: true };
}));

// read the project's websites again (phone, email, WhatsApp, social pages) — on the engine, after any search
r.post('/google-ads/projects/:id/enrich', ah(async (req) => {
  await need(req);
  const p = await ownProject(req);
  if (p.enrich === 'queued' || p.enrich === 'running') return projectDTO(p);
  if (p.enrichedAt && Date.now() - new Date(p.enrichedAt).getTime() < 10 * 60e3) throw httpError(429, 'Websites were just read — try again in a few minutes');
  const set = { enrich: 'queued', enrichAskedAt: new Date(), enrichDone: 0, enrichTotal: 0 };
  await col('gprojects').updateOne({ _id: p._id }, { $set: set, $unset: { enrichError: '' } });
  return projectDTO({ ...p, ...set });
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
