// AI Connect — big data for the AI (the read_rows, analyze and export_file tools in aiConnect.js).
//
//   read_rows   any columns of the leads or the ads, as a compact table, as many rows as fit the AI (max_chars) —
//               with a cursor for the next part. A few columns → thousands of rows per call.
//   analyze     counts / groups / sums over EVERY matching row on the server (lakhs of rows), only the result goes out.
//   export_file every matching row (no limit) into a CSV file with a secret download link (24 hours).
//
// Ads are shared between accounts (one ad = one document), so an account only ever sees the ads of ITS leads' pages,
// and an ad's keywords only as far as they are this account's own keywords.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { col, log } from './db.js';
import { adHistoryText, priceRange, runningDays } from './leads.js';

const DAY = 86400e3;
export const FILE_TTL_MS = DAY;
const FILE_DIR = process.env.AI_FILES_DIR || path.join(os.tmpdir(), 'fblf-ai-files');

// ---------------- the columns ----------------
const list = (v) => (Array.isArray(v) ? v.filter((x) => x !== '' && x != null) : v ? [v] : []);
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const iso = (d) => (d ? new Date(d).toISOString().slice(0, 16).replace('T', ' ') : '');
const has = (l, f) => Array.isArray(l[f]) && l[f].length > 0;

// countries and postcodes say nothing about the area; the address of a page is free text ("House 5, Road 2, Dhanmondi, Dhaka 1205, Bangladesh")
const COUNTRY_WORDS = /^(bangladesh|india|pakistan|nepal|sri lanka|united states|usa|united kingdom|uk|uae|united arab emirates|saudi arabia|malaysia|singapore|canada|australia|bd)$/i;
function addressParts(a) {
  return String(a || '')
    .split(/[,،\n]/)
    .map((s) => s.replace(/\b\d{3,6}\b/g, '').replace(/[-–]+$/, '').replace(/\s+/g, ' ').trim())
    .filter((s) => s && !COUNTRY_WORDS.test(s));
}

/** name → { p: the document fields it needs, v: the value (a list for multi-value columns), num, list, about }. */
export const LEAD_FIELDS = {
  page_id: { p: ['pageId'], v: (l) => l.pageId, about: 'Facebook page id' },
  name: { p: ['pageName'], v: (l) => l.pageName },
  category: { p: ['category'], v: (l) => l.category },
  main_category: { p: ['category'], v: (l) => String(l.category || '').split(',')[0].trim(), about: 'first category only' },
  country: { p: ['country'], v: (l) => l.country },
  address: { p: ['address'], v: (l) => l.address },
  address_city: { p: ['address'], v: (l) => addressParts(l.address).at(-1) || '', about: 'last part of the address (best effort)' },
  address_area: { p: ['address'], v: (l) => { const a = addressParts(l.address); return a.length > 1 ? a.at(-2) : ''; }, about: 'the part before the city (best effort)' },
  phones: { p: ['phones'], v: (l) => list(l.phones), list: true },
  whatsapp: { p: ['whatsapp'], v: (l) => list(l.whatsapp), list: true },
  emails: { p: ['emails'], v: (l) => list(l.emails), list: true },
  website: { p: ['website'], v: (l) => l.website },
  instagram: { p: ['instagram'], v: (l) => l.instagram },
  other_links: { p: ['socials'], v: (l) => list(l.socials), list: true },
  has_phone: { p: ['phones'], v: (l) => has(l, 'phones') },
  has_whatsapp: { p: ['whatsapp'], v: (l) => has(l, 'whatsapp') },
  has_email: { p: ['emails'], v: (l) => has(l, 'emails') },
  has_website: { p: ['website'], v: (l) => !!l.website },
  has_any_contact: { p: ['phones', 'whatsapp', 'emails'], v: (l) => has(l, 'phones') || has(l, 'whatsapp') || has(l, 'emails') },
  followers: { p: ['followersNum', 'followers'], v: (l) => l.followersNum ?? num(l.followers), num: true },
  likes: { p: ['likes'], v: (l) => num(l.likes), num: true },
  bio: { p: ['about.bio'], v: (l) => l.about?.bio },
  hours: { p: ['about.hours'], v: (l) => l.about?.hours },
  page_price_range: { p: ['about.priceRange'], v: (l) => l.about?.priceRange },
  service_area: { p: ['about.serviceArea'], v: (l) => l.about?.serviceArea },
  services: { p: ['about.services'], v: (l) => l.about?.services },
  rating: { p: ['about.rating'], v: (l) => l.about?.rating },
  page_info: { p: ['about.pageInfo'], v: (l) => l.about?.pageInfo },
  active_ads: { p: ['adCount'], v: (l) => l.adCount || 0, num: true },
  // the ad check (adCheck.js): running ads now / ran before / no ads / not checked, and ads per month
  ad_status: { p: ['adStatus'], v: (l) => ({ live: 'running', ran: 'ran_before', none: 'no_ads' })[l.adStatus] || 'not_checked' },
  ads_running_now: { p: ['adStatus', 'adsNow'], v: (l) => (l.adStatus === 'live' ? l.adsNow || 0 : 0), num: true },
  ads_last_seen: { p: ['lastAdAt'], v: (l) => l.lastAdAt },
  ads_checked_at: { p: ['adCheckedAt'], v: (l) => (l.adCheckedAt ? new Date(l.adCheckedAt).toISOString().slice(0, 10) : '') },
  ads_per_month: { p: ['adHistory'], v: (l) => adHistoryText(l.adHistory) },
  advertising_since: { p: ['firstAdDate'], v: (l) => l.firstAdDate },
  running_days: { p: ['firstAdDate'], v: (l) => (l.firstAdDate ? runningDays(l.firstAdDate) : null), num: true },
  orders_via: { p: ['orderVia'], v: (l) => list(l.orderVia), list: true },
  ad_formats: { p: ['adFormats'], v: (l) => list(l.adFormats), list: true },
  website_type: { p: ['siteType'], v: (l) => l.siteType },
  website_platform: { p: ['sitePlatform'], v: (l) => l.sitePlatform },
  best_hook: { p: ['ins.bestHook'], v: (l) => l.ins?.bestHook },
  offers: { p: ['ins.offers'], v: (l) => list(l.ins?.offers), list: true },
  ad_price_range: { p: ['ins.priceMin', 'ins.priceMax'], v: (l) => priceRange(l.ins) },
  ad_price_min: { p: ['ins.priceMin'], v: (l) => num(l.ins?.priceMin), num: true },
  ad_price_max: { p: ['ins.priceMax'], v: (l) => num(l.ins?.priceMax), num: true },
  ad_landing_links: { p: ['adLinks'], v: (l) => list(l.adLinks), list: true },
  sample_ad_text: { p: ['adSample'], v: (l) => l.adSample },
  status: { p: ['status'], v: (l) => l.status || 'New' },
  notes: { p: ['notes'], v: (l) => l.notes },
  keywords: { p: ['keywords'], v: (l) => list(l.keywords), list: true },
  source: { p: ['sources'], v: (l) => (l.sources?.length ? list(l.sources) : ['search']), list: true },
  page_read: { p: ['scrapeStatus'], v: (l) => l.scrapeStatus || '' },
  added: { p: ['createdAt'], v: (l) => iso(l.createdAt) },
  month_added: { p: ['createdAt'], v: (l) => (l.createdAt ? new Date(l.createdAt).toISOString().slice(0, 7) : '') },
  updated: { p: ['updatedAt'], v: (l) => iso(l.updatedAt) },
  facebook_page: { p: ['pageUrl', 'pageId'], v: (l) => l.pageUrl || `https://www.facebook.com/${l.pageId}` },
  ad_library: { p: ['pageId'], v: (l) => `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&view_all_page_id=${l.pageId}` },
};

const FORMATS = { VIDEO: 'Video', IMAGE: 'Image', CAROUSEL: 'Carousel', MULTI_IMAGES: 'Multi image', DPA: 'Catalog', DCO: 'Dynamic' };
export const AD_FIELDS = {
  ad_id: { p: ['adId'], v: (a) => a.adId },
  page_id: { p: ['pageId'], v: (a) => a.pageId },
  page_name: { p: ['pageName'], v: (a) => a.pageName },
  text: { p: ['body'], v: (a) => a.body, about: 'the ad caption' },
  headline: { p: ['title'], v: (a) => a.title },
  caption: { p: ['caption'], v: (a) => a.caption, about: 'the link caption under the ad' },
  link: { p: ['linkUrl'], v: (a) => a.linkUrl },
  button: { p: ['cta'], v: (a) => a.cta },
  button_type: { p: ['ctaType'], v: (a) => a.ctaType },
  format: { p: ['format'], v: (a) => FORMATS[a.format] || a.format || '' },
  started: { p: ['startDate'], v: (a) => a.startDate },
  month_started: { p: ['startDate'], v: (a) => String(a.startDate || '').slice(0, 7) },
  running_days: { p: ['startDate'], v: (a) => (a.startDate ? runningDays(a.startDate) : null), num: true },
  platforms: { p: ['platforms'], v: (a) => list(a.platforms), list: true },
  versions: { p: ['versions'], v: (a) => a.versions || 1, num: true },
  keywords: { p: ['keywords', 'keyword'], v: (a, lead) => list(a.keywords || [a.keyword]).filter((k) => lead?.keywords?.includes(k)), list: true },
  hook: { p: ['ins.hook'], v: (a) => a.ins?.hook },
  offers: { p: ['ins.offers'], v: (a) => list(a.ins?.offers), list: true },
  prices: { p: ['ins.prices'], v: (a) => list(a.ins?.prices), list: true },
  price_min: { p: ['ins.prices'], v: (a) => (a.ins?.prices?.length ? Math.min(...a.ins.prices) : null), num: true },
  ad_link: { p: ['adId'], v: (a) => `https://www.facebook.com/ads/library/?id=${a.adId}` },
};

export const DEFAULT_FIELDS = {
  leads: ['page_id', 'name', 'category', 'phones', 'whatsapp', 'emails', 'website', 'address', 'active_ads', 'running_days', 'status'],
  ads: ['ad_id', 'page_id', 'page_name', 'started', 'format', 'headline', 'text'],
};

/** For the tool descriptions: every column name. Ads may also use any lead column as lead.<name> (the page's lead). */
export const fieldNames = (ds) => Object.keys(ds === 'ads' ? AD_FIELDS : LEAD_FIELDS);

const fieldError = (msg) => Object.assign(new Error(msg), { tool: true });

/** Column names → resolved columns. "lead.x" on ads reads the column x of the ad's lead. */
function resolveFields(ds, names) {
  const out = [];
  for (const raw of names) {
    const name = String(raw || '').trim();
    if (!name) continue;
    if (ds === 'ads' && name.startsWith('lead.')) {
      const f = LEAD_FIELDS[name.slice(5)];
      if (!f) throw fieldError(`Unknown column ${name}. Lead columns: ${fieldNames('leads').join(', ')}`);
      out.push({ name, ...f, ofLead: true });
      continue;
    }
    const f = (ds === 'ads' ? AD_FIELDS : LEAD_FIELDS)[name];
    if (!f) throw fieldError(`Unknown column ${name}. Columns of ${ds}: ${fieldNames(ds).join(', ')}${ds === 'ads' ? ' — and lead.<any lead column>' : ''}`);
    out.push({ name, ...f });
  }
  return out;
}
const valueOf = (f, doc, lead) => (f.ofLead ? f.v(lead || {}) : f.v(doc, lead));

// ---------------- row conditions ("where") ----------------
const OPS = ['eq', 'ne', 'in', 'not_in', 'contains', 'not_contains', 'starts_with', 'gt', 'gte', 'lt', 'lte', 'empty', 'not_empty'];
const norm = (v) => {
  const s = v === true ? 'yes' : v === false ? 'no' : String(v ?? '').toLowerCase().trim();
  return s === 'true' ? 'yes' : s === 'false' ? 'no' : s;
};
function makeTest(c) {
  const op = OPS.includes(c.op) ? c.op : 'eq';
  const want = c.value;
  const wants = (Array.isArray(want) ? want : [want]).map(norm);
  const one = (x) => {
    const s = norm(x);
    switch (op) {
      case 'eq': return s === norm(want);
      case 'ne': return s !== norm(want);
      case 'in': return wants.includes(s);
      case 'not_in': return !wants.includes(s);
      case 'contains': return wants.some((w) => s.includes(w));
      case 'not_contains': return !wants.some((w) => s.includes(w));
      case 'starts_with': return wants.some((w) => s.startsWith(w));
      case 'gt': return x !== null && x !== '' && Number(x) > Number(want);
      case 'gte': return x !== null && x !== '' && Number(x) >= Number(want);
      case 'lt': return x !== null && x !== '' && Number(x) < Number(want);
      case 'lte': return x !== null && x !== '' && Number(x) <= Number(want);
      default: return false;
    }
  };
  const empty = (v) => v == null || v === '' || v === false || (Array.isArray(v) && !v.length);
  return (v) => {
    if (op === 'empty') return empty(v);
    if (op === 'not_empty') return !empty(v);
    if (Array.isArray(v)) {
      // a list matches when any value does — except the "not" tests, which need all of them
      if (op === 'ne' || op === 'not_in' || op === 'not_contains') return v.every(one);
      return v.length ? v.some(one) : one('');
    }
    return one(v);
  };
}
function buildWhere(ds, where = [], textContains) {
  const conds = (Array.isArray(where) ? where : []).slice(0, 30).map((c) => {
    const [f] = resolveFields(ds, [c?.field]);
    if (!f) throw fieldError('Each "where" condition needs a field');
    return { f, test: makeTest(c) };
  });
  const words = list(textContains).map(String).filter(Boolean).slice(0, 50);
  if (words.length) {
    const cols = resolveFields(ds, ds === 'ads' ? ['text', 'headline', 'caption'] : ['name', 'category', 'address', 'bio', 'services', 'notes', 'sample_ad_text']);
    const test = makeTest({ op: 'contains', value: words });
    conds.push({ any: cols, test });
  }
  return {
    fields: conds.flatMap((c) => c.any || [c.f]),
    match: (doc, lead) => conds.every((c) => (c.any ? c.any.some((f) => c.test(valueOf(f, doc, lead))) : c.test(valueOf(c.f, doc, lead)))),
  };
}

const projectionOf = (fields) => {
  const p = { _id: 1, pageId: 1 };
  for (const f of fields) if (!f.ofLead) for (const k of f.p) p[k] = 1;
  return p;
};
const leadProjectionOf = (fields) => {
  const p = { pageId: 1, keywords: 1 };
  for (const f of fields) if (f.ofLead) for (const k of f.p) p[k] = 1;
  return p;
};

// ---------------- the rows, streamed ----------------
/**
 * Every matching row, in a stable order. Leads: by _id, or by `sort` (then the cursor is an offset).
 * Ads: page by page (pageId, then _id) of the account's matching leads.
 * Yields { doc, lead, at } — `at` is the cursor that resumes right after this row.
 */
async function* rows(ds, ws, leadFilter, fields, { cursor, sort } = {}) {
  if (ds === 'leads') {
    if (sort) {
      let o = Number(cursor?.o) || 0;
      for await (const doc of col('leads').find(leadFilter).project(projectionOf(fields)).sort(sort).skip(o).batchSize(2000)) {
        o++;
        yield { doc, lead: doc, at: { o } };
      }
      return;
    }
    const f = cursor?.id ? { $and: [leadFilter, { _id: { $gt: cursor.id } }] } : leadFilter;
    for await (const doc of col('leads').find(f).project(projectionOf(fields)).sort({ _id: 1 }).batchSize(2000)) {
      yield { doc, lead: doc, at: { id: doc._id } };
    }
    return;
  }
  // ads: the pages of the matching leads first (small documents), then their ads, 300 pages at a time
  const leads = await col('leads').find(leadFilter).project(leadProjectionOf(fields)).toArray();
  leads.sort((a, b) => (a.pageId < b.pageId ? -1 : a.pageId > b.pageId ? 1 : 0));
  const leadOf = new Map(leads.map((l) => [l.pageId, l]));
  const ids = leads.map((l) => l.pageId);
  let i = 0;
  if (cursor?.p) {
    while (i < ids.length && ids[i] < cursor.p) i++;
  }
  const proj = projectionOf(fields);
  for (; i < ids.length; i += 300) {
    const chunk = ids.slice(i, i + 300);
    for await (const doc of col('ads').find({ pageId: { $in: chunk } }).project(proj).sort({ pageId: 1, _id: 1 }).allowDiskUse(true).batchSize(2000)) {
      if (cursor?.p && doc.pageId === cursor.p && cursor.a && String(doc._id) <= cursor.a) continue;
      yield { doc, lead: leadOf.get(doc.pageId), at: { p: doc.pageId, a: String(doc._id) } };
    }
  }
}

// a cursor travels through the AI as an opaque string
export const encodeCursor = (at) => (at ? Buffer.from(JSON.stringify(at.id ? { id: String(at.id) } : at)).toString('base64url') : null);
export function decodeCursor(s, oidOf) {
  if (!s) return null;
  try {
    const c = JSON.parse(Buffer.from(String(s), 'base64url').toString());
    if (c.id) c.id = oidOf(c.id);
    return c;
  } catch {
    throw fieldError('This cursor is not valid — start again without one');
  }
}

// ---------------- heavy work: at most a few at once per process ----------------
let running = 0;
const waiting = [];
const HEAVY_MAX = Number(process.env.AI_HEAVY_MAX) || 2;
async function heavy(fn) {
  if (running >= HEAVY_MAX) {
    await new Promise((res, rej) => {
      const t = setTimeout(() => {
        const k = waiting.indexOf(res);
        if (k >= 0) waiting.splice(k, 1);
        rej(fieldError('The server is busy with other big requests — try again in a minute'));
      }, 90e3);
      waiting.push(() => (clearTimeout(t), res()));
    });
  }
  running++;
  try {
    return await fn();
  } finally {
    running--;
    waiting.shift()?.();
  }
}

// ---------------- read_rows ----------------
const cell = (v, maxCell) => {
  let s = Array.isArray(v) ? v.join(' | ') : v === true ? 'yes' : v === false ? 'no' : v == null ? '' : String(v);
  s = s.replace(/[\t\r\n]+/g, ' ').trim();
  return s.length > maxCell ? `${s.slice(0, maxCell - 1)}…` : s;
};

/** One part of the rows as a tab-separated table that fits max_chars. */
export async function readRows({ ds, ws, leadFilter, fieldList, where, textContains, cursor, sort, maxChars, maxRows, maxCell }) {
  const fields = resolveFields(ds, fieldList?.length ? fieldList : DEFAULT_FIELDS[ds]);
  const w = buildWhere(ds, where, textContains);
  const need = [...fields, ...w.fields];
  const head = fields.map((f) => f.name).join('\t');
  const lines = [];
  let size = head.length + 1;
  let last = null;
  let more = false;
  const t0 = Date.now();
  const run = async () => {
    for await (const r of rows(ds, ws, leadFilter, need, { cursor, sort })) {
      if (!w.match(r.doc, r.lead)) {
        // nothing matched for a long stretch: still move the cursor on, so the next call does not scan it again
        if (Date.now() - t0 > 100e3) {
          last = r.at;
          more = true;
          break;
        }
        continue;
      }
      const line = fields.map((f) => cell(valueOf(f, r.doc, r.lead), maxCell)).join('\t');
      if (lines.length && (size + line.length + 1 > maxChars || lines.length >= maxRows)) {
        more = true;
        break;
      }
      lines.push(line);
      size += line.length + 1;
      last = r.at;
    }
  };
  await (ds === 'ads' ? heavy(run) : run());
  return { head, lines, more, next: more ? encodeCursor(last) : null };
}

// ---------------- analyze ----------------
const METRIC_OPS = ['sum', 'avg', 'min', 'max', 'count_distinct', 'count_not_empty'];
export async function analyze({ ds, ws, leadFilter, groupBy, metrics, where, textContains, top, sortBy, splitLists, maxChars }) {
  const gFields = resolveFields(ds, list(groupBy).slice(0, 3));
  const mDefs = (Array.isArray(metrics) ? metrics : []).slice(0, 10).map((m) => {
    if (!METRIC_OPS.includes(m?.op)) throw fieldError(`metric op must be one of ${METRIC_OPS.join(', ')}`);
    const [f] = resolveFields(ds, [m.field]);
    return { op: m.op, f, label: `${m.op}_${f.name}`.replace(/\./g, '_') };
  });
  const w = buildWhere(ds, where, textContains);
  const need = [...gFields, ...mDefs.map((m) => m.f), ...w.fields];
  const groups = new Map();
  let scanned = 0;
  let matched = 0;
  const blank = () => ({ n: 0, m: mDefs.map((m) => (m.op === 'count_distinct' ? new Set() : { s: 0, c: 0, min: null, max: null })) });
  const keysOf = (doc, lead) => {
    let keys = [[]];
    for (const f of gFields) {
      const v = valueOf(f, doc, lead);
      const vals = Array.isArray(v) ? (splitLists ? (v.length ? [...new Set(v.map((x) => cell(x, 200)))] : ['(empty)']) : [cell(v, 200) || '(empty)']) : [cell(v, 200) || '(empty)'];
      keys = keys.flatMap((k) => vals.map((x) => [...k, x]));
    }
    return keys;
  };
  await heavy(async () => {
    for await (const r of rows(ds, ws, leadFilter, need)) {
      scanned++;
      if (!w.match(r.doc, r.lead)) continue;
      matched++;
      const mv = mDefs.map((m) => valueOf(m.f, r.doc, r.lead));
      for (const k of keysOf(r.doc, r.lead)) {
        const key = JSON.stringify(k);
        let g = groups.get(key);
        if (!g) {
          if (groups.size >= 1_000_000) continue; // a column with a value per row: enough
          groups.set(key, (g = blank()));
        }
        g.n++;
        mDefs.forEach((m, i) => {
          const v = mv[i];
          const acc = g.m[i];
          if (m.op === 'count_distinct') {
            for (const x of Array.isArray(v) ? v : [v]) if (x !== '' && x != null && acc.size < 1e6) acc.add(String(x));
            return;
          }
          if (m.op === 'count_not_empty') {
            if (!(v == null || v === '' || v === false || (Array.isArray(v) && !v.length))) acc.c++;
            return;
          }
          for (const x of Array.isArray(v) ? v : [v]) {
            const n = Number(x);
            if (x === '' || x == null || !Number.isFinite(n)) continue;
            acc.s += n;
            acc.c++;
            acc.min = acc.min == null || n < acc.min ? n : acc.min;
            acc.max = acc.max == null || n > acc.max ? n : acc.max;
          }
        });
      }
    }
  });
  const round = (x) => (x == null ? null : Math.round(x * 100) / 100);
  let out = [...groups.entries()].map(([key, g]) => {
    const row = {};
    JSON.parse(key).forEach((v, i) => (row[gFields[i].name] = v));
    row.rows = g.n;
    row.pct = matched ? round((g.n * 100) / matched) : 0;
    mDefs.forEach((m, i) => {
      const a = g.m[i];
      row[m.label] = m.op === 'count_distinct' ? a.size : m.op === 'count_not_empty' ? a.c : m.op === 'sum' ? round(a.s) : m.op === 'avg' ? (a.c ? round(a.s / a.c) : null) : round(a[m.op]);
    });
    return row;
  });
  const by = sortBy && sortBy !== 'rows' ? sortBy : 'rows';
  if (by === 'value') out.sort((a, b) => String(a[gFields[0]?.name]).localeCompare(String(b[gFields[0]?.name])));
  else out.sort((a, b) => (Number(b[by]) || 0) - (Number(a[by]) || 0));
  const groupsTotal = out.length;
  out = out.slice(0, top);
  // the answer must fit the AI too
  let size = 0;
  let cut = out.length;
  for (let i = 0; i < out.length; i++) {
    size += JSON.stringify(out[i]).length + 2;
    if (size > maxChars) {
      cut = i;
      break;
    }
  }
  const shown = out.slice(0, Math.max(1, cut));
  return {
    dataset: ds,
    rows_scanned: scanned,
    rows_matched: matched,
    groups_total: groupsTotal,
    groups_shown: gFields.length ? shown.length : undefined,
    note:
      [
        gFields.some((f) => f.list) && splitLists ? 'A row with several values in a grouped column counts once in each of its groups, so the groups can add up to more than rows_matched.' : '',
        groupsTotal > shown.length ? `Only the top ${shown.length} groups are shown — raise top / max_chars, add filters, or use export_file for all of them.` : '',
        gFields.some((f) => f.name.includes('address_')) ? 'address_city / address_area are read from free-text addresses — a best effort; many pages have no address.' : '',
      ].filter(Boolean).join(' ') || undefined,
    ...(gFields.length ? { groups: shown } : shown[0] ? { totals: shown[0] } : {}),
  };
}

// ---------------- export_file ----------------
const csvCell = (v) => {
  let s = cell(v, 32000);
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // never a formula when opened in Excel
  return /[",\n]/.test(s) || s.includes(',') ? `"${s.replace(/"/g, '""')}"` : s;
};
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const fileOf = (id) => path.join(FILE_DIR, `${id}.csv`);

/** Starts writing the CSV in the background; resolves with the file's record (and the secret key, once). */
export async function startExport({ ds, ws, userId, leadFilter, fieldList, where, textContains, maxRows, name }) {
  const fields = resolveFields(ds, fieldList?.length ? fieldList : fieldNames(ds));
  const w = buildWhere(ds, where, textContains);
  const building = await col('aifiles').countDocuments({ workspaceId: ws, state: 'building' });
  if (building >= 3) throw fieldError('3 files are being made for this account already — wait until one is ready (export_status)');
  await fs.promises.mkdir(FILE_DIR, { recursive: true });
  const id = crypto.randomBytes(9).toString('base64url');
  const key = crypto.randomBytes(24).toString('base64url');
  const now = new Date();
  const fileName = `${String(name || `fb-${ds}`).replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || `fb-${ds}`}-${now.toISOString().slice(0, 10)}.csv`;
  const doc = {
    _id: id, keyHash: sha(key), workspaceId: ws, userId, dataset: ds, fields: fields.map((f) => f.name), fileName,
    state: 'building', rows: 0, bytes: 0, createdAt: now, beatAt: now, expiresAt: new Date(now.getTime() + FILE_TTL_MS), pid: process.pid,
  };
  await col('aifiles').insertOne(doc);
  const preview = [];
  const write = async () => {
    const out = fs.createWriteStream(fileOf(id));
    const put = async (s) => {
      if (!out.write(s)) await once(out, 'drain');
    };
    let n = 0;
    let bytes = 0;
    let beat = Date.now();
    try {
      const head = fields.map((f) => f.name).join(',') + '\n';
      await put(head);
      bytes += Buffer.byteLength(head);
      for await (const r of rows(ds, ws, leadFilter, [...fields, ...w.fields])) {
        if (!w.match(r.doc, r.lead)) continue;
        const vals = fields.map((f) => valueOf(f, r.doc, r.lead));
        const line = vals.map(csvCell).join(',') + '\n';
        await put(line);
        bytes += Buffer.byteLength(line);
        if (preview.length < 5) preview.push(Object.fromEntries(fields.map((f, i) => [f.name, cell(vals[i], 120)])));
        if (++n >= maxRows) break;
        if (Date.now() - beat > 5e3) {
          beat = Date.now();
          await col('aifiles').updateOne({ _id: id }, { $set: { rows: n, bytes, beatAt: new Date() } });
        }
      }
      out.end();
      await once(out, 'finish');
      await col('aifiles').updateOne({ _id: id }, { $set: { state: 'ready', rows: n, bytes, readyAt: new Date(), beatAt: new Date(), preview, capped: n >= maxRows } });
    } catch (e) {
      out.destroy();
      fs.promises.rm(fileOf(id), { force: true }).catch(() => {});
      await col('aifiles').updateOne({ _id: id }, { $set: { state: 'failed', error: e.tool ? e.message : 'The file could not be made', beatAt: new Date() } });
      if (!e.tool) await log('warn', `AI Connect export ${id} failed: ${e.message}`).catch(() => {});
    }
  };
  const job = heavy(write).catch(async (e) => {
    await col('aifiles').updateOne({ _id: id }, { $set: { state: 'failed', error: e.message } });
  });
  return { doc, key, job };
}

/** The file's record as the AI sees it (a stalled build — its process gone — counts as failed). */
export async function fileStatus(ws, id) {
  const d = await col('aifiles').findOne({ _id: String(id || ''), workspaceId: ws });
  if (!d) return null;
  if (d.state === 'building' && Date.now() - new Date(d.beatAt).getTime() > 120e3) {
    await col('aifiles').updateOne({ _id: d._id, state: 'building' }, { $set: { state: 'failed', error: 'The server restarted while the file was being made — make it again' } });
    return { ...d, state: 'failed', error: 'The server restarted while the file was being made — make it again' };
  }
  return d;
}

/** GET /ai/files/:id/:key/:name — the download (the key in the link is the only password; 24 hours). */
export async function sendFile(req, res) {
  const d = await col('aifiles').findOne({ _id: String(req.params.id || '') });
  if (!d || d.keyHash !== sha(String(req.params.key || '')) || new Date(d.expiresAt) < new Date()) return res.status(404).json({ error: 'This file link is wrong or has expired (links work for 24 hours) — ask the AI to make the file again.' });
  if (d.state === 'building') return res.status(409).set('Retry-After', '15').json({ state: 'building', rows_so_far: d.rows, error: 'The file is still being made — try again in a little while.' });
  if (d.state !== 'ready') return res.status(410).json({ error: d.error || 'This file could not be made — ask the AI to make it again.' });
  const f = fileOf(d._id);
  const st = await fs.promises.stat(f).catch(() => null);
  if (!st) return res.status(410).json({ error: 'This file is gone (the server restarted) — ask the AI to make it again.' });
  res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Length': String(st.size), 'Content-Disposition': `attachment; filename="${d.fileName}"`, 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' });
  if (req.method === 'HEAD') return res.end();
  col('aifiles').updateOne({ _id: d._id }, { $inc: { downloads: 1 }, $set: { lastDownload: new Date() } }).catch(() => {});
  fs.createReadStream(f).pipe(res);
}

// expired or forgotten files leave the disk (every process sweeps; the records go by their TTL index)
async function sweep() {
  const names = await fs.promises.readdir(FILE_DIR).catch(() => []);
  if (!names.length) return;
  const ids = names.filter((n) => n.endsWith('.csv')).map((n) => n.slice(0, -4));
  const live = new Set((await col('aifiles').find({ _id: { $in: ids }, expiresAt: { $gt: new Date() }, state: { $ne: 'failed' } }).project({ _id: 1 }).toArray()).map((d) => d._id));
  for (const id of ids) {
    if (live.has(id)) continue;
    const st = await fs.promises.stat(fileOf(id)).catch(() => null);
    if (st && Date.now() - st.mtimeMs > 10 * 60e3) await fs.promises.rm(fileOf(id), { force: true }).catch(() => {});
  }
}
let swept = false;
export function startSweep() {
  if (swept) return;
  swept = true;
  setInterval(() => sweep().catch(() => {}), 15 * 60e3).unref();
  sweep().catch(() => {});
}

/** The page ids of the leads that match the filters and the "where" conditions (for the write tools). */
export async function matchingPageIds({ ws, leadFilter, where, textContains, max }) {
  const w = buildWhere('leads', where, textContains);
  const ids = [];
  for await (const r of rows('leads', ws, leadFilter, [...resolveFields('leads', ['page_id']), ...w.fields])) {
    if (!w.match(r.doc, r.lead)) continue;
    ids.push(r.doc.pageId);
    if (ids.length > max) break;
  }
  return ids;
}
