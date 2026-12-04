// Ad check: is a Page running ads right now? Opens the Page's own Ad Library view (view_all_page_id, active ads,
// all countries) through the Ad Library proxy pool — one request, 3–4 s, the exact number of active ads and up
// to ~30 of them. The answer is saved on the shared page (pages) and copied into every workspace's lead:
//
//   adStatus   'live' (running ads now) | 'ran' (ran ads before, none now) | 'none' (never seen an ad) | unset (not checked)
//   adsNow     active ads at the last check        adCheckedAt  when
//   lastAdAt   the last day an ad was seen running (YYYY-MM-DD)
//   adHistory  [{ m: 'YYYY-MM', n }] ads running per month, the last 24 months (from every ad we know and every check)
//
// Two ways a page gets checked (both run on the engine, behind the keyword searches — never slowing them):
//   manual  "Check ads" on a project / on all projects (adWant + adWantBatch on the page, a batch doc for progress)
//   auto    the mixed rule, when it is on (Settings → Ad check): running ads → every liveDays, none → idleDays,
//           none for sleepAfter checks in a row → sleepDays. adDueAt is when a page is next due.
//
// Facebook does not show every Page's stopped ads (only some), so the month history is built from what we see:
// the ads collected by searches (start date → last seen) and every check from here on.
import { col, log } from './db.js';
import { getSettings } from './settings.js';
import { adCheckPool, extractFromJson, lanesFor, openAdlibSession, serverCollectorActiveCount } from './adlibCollector.js';
import { sanitizeAd } from './leads.js';
import { refreshPageAdFacts } from './adFacts.js';
import { insightsAfterIngest } from './insights.js';
import { adPageIdOf, getHtml } from './pageReader.js';
import { proxyPool } from './proxies.js';
import { isEngine } from './roles.js';
import { mainUrl } from './util.js';

export const AD_CHECK_DEFAULTS = {
  auto: false, // the automatic re-check (the mixed rule) — off until the admin turns it on
  liveDays: 15, // running ads → checked again after this many days
  idleDays: 30, // no ads now → after this many days
  sleepDays: 60, // no ads sleepAfter checks in a row → after this many days
  sleepAfter: 3,
  perDay: 6000, // automatic checks a day at most (manual ones don't count)
  lanes: 4, // pages checked at the same time
};
const LIMITS = { liveDays: [1, 365], idleDays: [1, 365], sleepDays: [1, 730], sleepAfter: [1, 20], perDay: [0, 200000], lanes: [1, 20] };

export async function getAdCheckSettings() {
  const doc = await col('settings').findOne({ _id: 'main' }, { projection: { adCheck: 1 } });
  return { ...AD_CHECK_DEFAULTS, ...(doc?.adCheck || {}) };
}
export async function updateAdCheckSettings(patch = {}) {
  const next = await getAdCheckSettings();
  if ('auto' in patch) next.auto = Boolean(patch.auto);
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) if (k in patch) next[k] = Math.min(hi, Math.max(lo, Math.round(Number(patch[k]) || 0)));
  await col('settings').updateOne({ _id: 'main' }, { $set: { adCheck: next } }, { upsert: true });
  if ('auto' in patch) await log('info', `Ad check: automatic re-check turned ${next.auto ? 'on' : 'off'}`);
  return next;
}

const DAY = 86400e3;
const today = () => new Date().toISOString().slice(0, 10);
const monthOf = (d) => String(d).slice(0, 7);
const isNum = (id) => /^\d{5,25}$/.test(String(id || ''));
const libUrl = (id) => `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=${id}&search_type=page&media_type=all`;

let rr = Math.floor(Math.random() * 1000);
/** Open the Ad Library view of one Page through the pool (a few IPs if one fails). */
async function openLibrary(pool, id) {
  let last;
  for (let t = 0; t < 4; t++) {
    try {
      return await openAdlibSession(pool[rr++ % pool.length], libUrl(id));
    } catch (e) {
      last = e;
    }
  }
  throw last || new Error('no proxy');
}

/**
 * Ask the Ad Library about one Page ID. → { count, ads, known } — `known`: the Ad Library knows this ID as a Page
 * (a profile's own ID is not one: it answers 0 ads and no page name, which would wrongly say "no ads").
 */
export async function libraryCheck(pool, id) {
  const sess = await openLibrary(pool, id);
  const html = sess.html;
  if (!html.includes('search_results_connection')) throw new Error('the Ad Library sent no results');
  const adsMap = new Map();
  const state = { cursor: null, hasNext: false, totalResults: null };
  for (const sm of html.matchAll(/<script type="application\/json"[^>]*>([\s\S]*?)<\/script>/g)) {
    if (!sm[1].includes('ad_archive_id') && !sm[1].includes('search_results_connection')) continue;
    try {
      extractFromJson(JSON.parse(sm[1]), adsMap, state, '');
    } catch {
      /* not JSON */
    }
  }
  if (state.totalResults == null) {
    const cm = html.match(/"search_results_connection":\{"count":(\d+)/);
    if (cm) state.totalResults = Number(cm[1]);
  }
  const ads = [...adsMap.values()].filter((a) => a.pageId === String(id));
  const count = Math.max(Number(state.totalResults) || 0, ads.length);
  return { count, ads, known: count > 0 || html.includes('"page_name"') };
}

/**
 * A Page known only by its username (pasted link) or a profile ID: read its Facebook page for the Ad Library ID.
 * → the ID; '' = the page opened and has none (a person's profile, a page that is gone); null = it could not be
 * opened (IPs blocked, network) — then the check is tried again later.
 */
async function resolveAdPageId(page) {
  const url = mainUrl(page);
  if (!url) return '';
  const s = await getSettings();
  const own = adCheckPool(s);
  const pool = own.own ? own.pool : proxyPool(s); // its own IPs when it has them, else the page reader's
  if (!pool.length) return null;
  for (let t = 0; t < 3; t++) {
    const proxy = pool[rr++ % pool.length];
    try {
      const res = await getHtml(url, proxy);
      if (res.login || !res.html) continue;
      if (res.status === 404) return '';
      const id = adPageIdOf(res.html);
      if (id) return id;
      if (res.html.includes('ProfileCometHeaderQuery') || res.html.includes('profile_tile_items') || res.html.includes('CometErrorRoot')) return ''; // opened: no Ad Library ID
    } catch {
      /* next IP */
    }
  }
  return null;
}

/**
 * Month history of one or more Pages from every ad we know (start date → last seen) and the checks' counts
 * (adMonthMax). Saves adHistory, lastAdAt and adEver on the pages. Returns pageId → { lastCount: ads seen on the last day }.
 */
export async function refreshAdHistory(pageIds) {
  const ids = [...new Set((pageIds || []).map(String))];
  if (!ids.length) return new Map();
  const from = new Date();
  from.setUTCMonth(from.getUTCMonth() - 23, 1);
  const first = from.toISOString().slice(0, 7);
  const months = [];
  for (let d = new Date(from); d <= new Date(); d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 7));
  const per = new Map(ids.map((id) => [id, { counts: new Map(), last: '', lastCount: 0 }]));
  const cur = col('ads').find({ pageId: { $in: ids } }, { projection: { pageId: 1, startDate: 1, updatedAt: 1, seenAt: 1, createdAt: 1 } });
  for await (const a of cur) {
    const p = per.get(a.pageId);
    if (!p) continue;
    const seen = [a.seenAt, a.updatedAt, a.createdAt].filter(Boolean).map((d) => new Date(d).getTime());
    const lastSeen = seen.length ? new Date(Math.max(...seen)).toISOString().slice(0, 10) : '';
    const start = /^\d{4}-\d{2}/.test(a.startDate || '') ? a.startDate.slice(0, 7) : monthOf(lastSeen);
    if (lastSeen > p.last) {
      p.last = lastSeen;
      p.lastCount = 0;
    }
    if (lastSeen && lastSeen === p.last) p.lastCount++;
    const end = monthOf(lastSeen || start);
    for (const m of months) if (m >= start && m <= end && m >= first) p.counts.set(m, (p.counts.get(m) || 0) + 1);
  }
  const pages = await col('pages').find({ pageId: { $in: ids } }, { projection: { pageId: 1, adMonthMax: 1, lastAdAt: 1 } }).toArray();
  const ops = [];
  for (const pg of pages) {
    const p = per.get(pg.pageId);
    for (const [m, n] of Object.entries(pg.adMonthMax || {})) if (m >= first && n > (p.counts.get(m) || 0)) p.counts.set(m, n);
    const adHistory = months.filter((m) => p.counts.get(m)).map((m) => ({ m, n: p.counts.get(m) }));
    const lastAdAt = [p.last, pg.lastAdAt || ''].sort().pop();
    const set = { adHistory, ...(lastAdAt ? { lastAdAt } : {}) };
    if (adHistory.length || lastAdAt) set.adEver = true;
    ops.push({ updateOne: { filter: { pageId: pg.pageId }, update: { $set: set } } });
  }
  if (ops.length) await col('pages').bulkWrite(ops, { ordered: false });
  return per;
}

/** The ad fields of the pages, copied into every workspace's lead (only these — fast, no billing involved). */
export const AD_FIELDS = ['adStatus', 'adsNow', 'adCheckedAt', 'lastAdAt', 'adHistory', 'adCount'];
export async function syncAdFields(pageIds) {
  const ids = [...new Set((pageIds || []).map(String))];
  if (!ids.length) return;
  const pages = await col('pages').find({ pageId: { $in: ids } }, { projection: Object.fromEntries([['pageId', 1], ...AD_FIELDS.map((f) => [f, 1])]) }).toArray();
  const ops = pages.map((p) => {
    const set = {};
    for (const f of AD_FIELDS) if (p[f] !== undefined) set[f] = p[f];
    return { updateMany: { filter: { pageId: p.pageId }, update: { $set: set } } };
  }).filter((o) => Object.keys(o.updateMany.update.$set).length);
  if (ops.length) await col('leads').bulkWrite(ops, { ordered: false });
}

// ads collected by keyword searches (leads.js ingestAds, any process): those pages are running ads right now.
// Gathered and saved every 30 s, not on every batch of 100 ads.
const seenBySearch = new Set();
let seenTimer = null;
export function noteAdsSeen(pageIds) {
  for (const id of pageIds || []) if (seenBySearch.size < 50000) seenBySearch.add(String(id));
  if (!seenTimer) seenTimer = setTimeout(() => flushAdsSeen().catch((e) => log('warn', `Ad check (search ads): ${e.message}`)), 30e3);
}
async function flushAdsSeen() {
  seenTimer = null;
  const ids = [...seenBySearch];
  seenBySearch.clear();
  if (!ids.length) return;
  const ac = await getAdCheckSettings();
  const now = new Date();
  for (let i = 0; i < ids.length; i += 500) {
    const part = ids.slice(i, i + 500);
    await col('pages').updateMany(
      { pageId: { $in: part } },
      { $set: { adStatus: 'live', adEver: true, lastAdAt: today(), adMisses: 0, adCheckedAt: now, adDueAt: new Date(now.getTime() + ac.liveDays * DAY) } },
    );
    const counts = await refreshAdHistory(part);
    // ads now: the ads seen today (what the search just collected)
    await col('pages').bulkWrite([...counts].map(([pageId, c]) => ({ updateOne: { filter: { pageId }, update: { $set: { adsNow: c.lastCount } } } })), { ordered: false }).catch(() => {});
    await syncAdFields(part);
  }
}

/** Save what the Ad Library said about a page (and its ads), work out its status and next check, copy to the leads. */
export async function recordCheck(page, { count, ads }, ac, adPageId) {
  const now = new Date();
  const pageId = page.pageId;
  const libId = adPageId || pageId;
  if (ads.length) {
    // the ads seen go into the shared ads too (new ones show under the lead's ads) — the page is filed under its
    // own page ID, which for a pasted username is "@name", not the Ad Library's number
    await col('ads').bulkWrite(
      ads.slice(0, 60).map((a) => {
        const ad = sanitizeAd({ ...a, pageId });
        return {
          updateOne: {
            filter: { adId: ad.adId },
            update: { $set: { ...ad, updatedAt: now, seenAt: now }, $setOnInsert: { createdAt: now, keyword: '', keywords: [], projectIds: [], fromCheck: true } },
            upsert: true,
          },
        };
      }),
      { ordered: false },
    );
  }
  const misses = count > 0 ? 0 : (Number(page.adMisses) || 0) + 1;
  const ever = count > 0 || page.adEver || (await col('ads').countDocuments({ pageId }, { limit: 1 })) > 0;
  const status = count > 0 ? 'live' : ever ? 'ran' : 'none';
  const days = count > 0 ? ac.liveDays : misses >= ac.sleepAfter ? ac.sleepDays : ac.idleDays;
  const set = {
    adStatus: status,
    adsNow: count,
    adCheckedAt: now,
    adDueAt: new Date(now.getTime() + days * DAY),
    adMisses: misses,
    adCheckErr: '',
    adFails: 0,
    adWant: null,
    ...(adPageId && adPageId !== pageId ? { adPageId: libId } : {}),
    ...(count > 0 ? { lastAdAt: today(), adEver: true } : {}),
  };
  if (ads.length) set.adCount = await col('ads').countDocuments({ pageId }); // the ads we know of this page (new ones just saved)
  const upd = { $set: set, $unset: { adBusy: '', adBusyAt: '' } };
  if (count > 0) upd.$max = { [`adMonthMax.${today().slice(0, 7)}`]: count };
  await col('pages').updateOne({ pageId }, upd);
  await refreshAdHistory([pageId]);
  if (ads.length) {
    await refreshPageAdFacts([pageId]).catch(() => {});
    await insightsAfterIngest(ads.map((a) => String(a.adId)));
  }
  await syncAdFields([pageId]);
  return status;
}

/** Could not check: try again later (a wanted page 3 times, then it is given up for this round). */
async function recordFailure(page, error, ac) {
  const fails = (Number(page.adFails) || 0) + 1;
  const giveUp = fails >= 3;
  if (giveUp) await recordRoundResult(page, 'failed');
  const now = Date.now();
  await col('pages').updateOne(
    { pageId: page.pageId },
    {
      $set: {
        adCheckErr: String(error || 'failed').slice(0, 160),
        adFails: giveUp ? 0 : fails,
        adWant: page.adWant && !giveUp ? new Date(now + 5 * 60e3) : null,
        adDueAt: new Date(now + (giveUp ? Math.max(1, ac.idleDays / 10) * DAY : 3600e3)),
      },
      $unset: { adBusy: '', adBusyAt: '' },
    },
  );
}

/** A page that has no Ad Library ID at all (a person's profile, a deleted page): it can't be checked. */
async function recordNoId(page, ac, why) {
  await recordRoundResult(page, 'noid');
  await col('pages').updateOne(
    { pageId: page.pageId },
    { $set: { adCheckErr: why, adWant: null, adFails: 0, adDueAt: new Date(Date.now() + ac.sleepDays * DAY) }, $unset: { adBusy: '', adBusyAt: '' } },
  );
}

// ---------------- round history (Ad Tracker) ----------------
// A "round" is one manual check (an adcheckbatches doc). Every page it checks leaves one line in `adresults`
// that is never overwritten — the lead itself only keeps its latest status, so this is how "the December check"
// and "the January check" stay apart. Automatic checks (no round) are kept too, with roundId null.
//   adresults  { roundId, workspaceId, projectId, pageId, status: live|ran|none|noid|failed, adsNow, category, day, at }
//   the round  counts.<status> — its results so far
export const RESULT_STATUSES = ['live', 'ran', 'none', 'noid', 'failed'];
const BD_OFFSET = 6 * 3600e3; // Bangladesh time (UTC+6, no summer time) — the calendar's days
export const bdDay = (d) => new Date(new Date(d).getTime() + BD_OFFSET).toISOString().slice(0, 10);
const KEEP_RESULTS_DAYS = 400;
const roundCache = new Map(); // batch id → { workspaceId, projectId } (a few minutes)
async function roundOf(id) {
  if (!id) return null;
  const hit = roundCache.get(id);
  if (hit && Date.now() - hit.at < 5 * 60e3) return hit.v;
  const b = await col('adcheckbatches').findOne({ _id: String(id) }, { projection: { workspaceId: 1, projectId: 1, state: 1 } });
  const v = b ? { workspaceId: b.workspaceId, projectId: b.projectId || null } : null;
  roundCache.set(id, { at: Date.now(), v });
  if (roundCache.size > 500) roundCache.delete(roundCache.keys().next().value);
  return v;
}

/** One page's check result into the history (and its round's counts). Never throws. */
export async function recordRoundResult(page, status, adsNow = 0) {
  try {
    const now = new Date();
    const roundId = page.adWant && page.adWantBatch ? String(page.adWantBatch) : null;
    const round = await roundOf(roundId);
    await col('adresults').insertOne({
      roundId: round ? roundId : null,
      workspaceId: round?.workspaceId || null,
      projectId: round?.projectId || null,
      pageId: page.pageId,
      status,
      adsNow: Number(adsNow) || 0,
      category: page.category ? String(page.category).slice(0, 120) : '',
      day: bdDay(now),
      at: now,
    });
    if (round) await col('adcheckbatches').updateOne({ _id: roundId }, { $inc: { [`counts.${status}`]: 1 } });
  } catch (e) {
    log('warn', `Ad check history: ${e.message}`).catch(() => {});
  }
}

// the Ad Library failing again and again (every IP blocked, proxies down): the checker rests instead of spinning
const BREAK_AFTER = 20;
const BREAK_MS = 10 * 60e3;
let failStreak = 0;
let restUntil = 0;

/** Check one page from start to end (never throws). */
export async function checkOnePage(page, { pool, ac }) {
  try {
    let id = isNum(page.adPageId) ? page.adPageId : isNum(page.pageId) ? page.pageId : '';
    let resolved = false;
    if (!id) {
      id = await resolveAdPageId(page);
      resolved = true;
      if (id === null) throw new Error('could not open the Facebook page');
      if (!id) return recordNoId(page, ac, 'No Ad Library ID for this page (a profile, or the page is gone)');
    }
    let res = await libraryCheck(pool, id);
    if (!res.known && !resolved && page.pageUrl) {
      // a profile's own ID (profile.php?id=…): the Ad Library knows the Page behind it by another ID
      const other = await resolveAdPageId(page);
      if (other && other !== id) {
        id = other;
        res = await libraryCheck(pool, id);
      }
    }
    const status = await recordCheck(page, res, ac, id);
    await recordRoundResult(page, status, res.count);
    failStreak = 0;
    await col('adcheckdays').updateOne({ _id: today() }, { $inc: { [page.adWant ? 'manual' : 'auto']: 1, [`status.${res.count > 0 ? 'live' : 'other'}`]: 1 } }, { upsert: true });
  } catch (e) {
    await recordFailure(page, e?.message || e, ac).catch(() => {});
    if (++failStreak >= BREAK_AFTER && Date.now() > restUntil) {
      restUntil = Date.now() + BREAK_MS;
      failStreak = 0;
      log('warn', `Ad check: the Ad Library failed ${BREAK_AFTER} times in a row (${String(e?.message || e).slice(0, 80)}) — resting 10 min`);
    }
    await col('adcheckdays').updateOne({ _id: today() }, { $inc: { failed: 1 } }, { upsert: true }).catch(() => {});
  }
}

// ---------------- the engine loop ----------------
const running = new Set();
let lastNote = 0;
const CLAIM_PROJECTION = { pageId: 1, pageUrl: 1, adPageId: 1, adWant: 1, adWantBatch: 1, category: 1, adMisses: 1, adFails: 1, adEver: 1, adStatus: 1 };

export const ownLanes = (ac, ips) => Math.max(1, Math.min(ips, 20, Math.max(ac.lanes, Math.floor(ips / 6))));

async function claim(filter, sort) {
  return col('pages').findOneAndUpdate({ ...filter, adBusy: { $ne: true } }, { $set: { adBusy: true, adBusyAt: new Date() } }, { sort, projection: CLAIM_PROJECTION, returnDocument: 'after' });
}

/** Every few seconds on the engine: start checks while there is room. Searches first, then manual, then auto. */
export async function kickAdChecks() {
  if (!isEngine() || Date.now() < restUntil) return;
  const s = await getSettings();
  // its own IPs (Settings: adCheckReserve) → a separate engine: it runs at full speed and never takes the searches'
  // IPs; else it shares the Ad Library pool and steps aside for the keyword searches
  const { pool, own } = adCheckPool(s);
  if (!pool.length) return;
  const ac = await getAdCheckSettings();
  // the keyword searches come first: when they fill the collector's lanes, only one manual check runs beside them
  const searchesBusy = !own && serverCollectorActiveCount() >= Math.max(1, lanesFor(s) - 1);
  // with its own IPs: as many pages at a time as the IPs carry safely — one per 6 IPs, the same rule as the
  // search collector (50 IPs → 8), or the admin's number if higher; never more pages than IPs
  const lanes = searchesBusy ? 1 : own ? ownLanes(ac, pool.length) : ac.lanes;
  const now = new Date();
  let autoLeft = null;
  while (running.size < lanes) {
    let page = await claim({ adWant: { $ne: null, $lte: now } }, { adWant: 1 });
    if (!page && ac.auto && !searchesBusy) {
      if (autoLeft == null) {
        const d = await col('adcheckdays').findOne({ _id: today() });
        autoLeft = ac.perDay - (d?.auto || 0) - running.size;
      }
      if (autoLeft > 0) {
        page = await claim({ adDueAt: { $ne: null, $lte: now } }, { adDueAt: 1 });
        if (page) autoLeft--;
      } else if (Date.now() - lastNote > 6 * 3600e3) {
        lastNote = Date.now();
        log('info', `Ad check: today's ${ac.perDay} automatic checks are done — the rest wait for tomorrow`);
      }
    }
    if (!page) break;
    running.add(page.pageId);
    checkOnePage(page, { pool, ac }).finally(() => running.delete(page.pageId));
  }
}
export const adChecksRunning = () => running.size;

/** Engine start: checks that were running when the server stopped go back (the loop takes them again). */
export async function resetAdChecks() {
  const r = await col('pages').updateMany({ adBusy: true }, { $unset: { adBusy: '', adBusyAt: '' } });
  return r.modifiedCount;
}
/** A check that never finished (lost process) frees its page after 5 minutes. */
export async function freeStuckAdChecks() {
  await col('pages').updateMany({ adBusy: true, adBusyAt: { $lt: new Date(Date.now() - 5 * 60e3) }, pageId: { $nin: [...running] } }, { $unset: { adBusy: '', adBusyAt: '' } });
}

export async function ensureAdCheckIndexes() {
  await Promise.all([
    col('pages').createIndex({ adWant: 1 }, { partialFilterExpression: { adWant: { $type: 'date' } } }),
    col('pages').createIndex({ adDueAt: 1 }, { partialFilterExpression: { adDueAt: { $type: 'date' } } }),
    col('pages').createIndex({ adWantBatch: 1 }, { sparse: true }),
    col('pages').createIndex({ adStatus: 1 }, { sparse: true }),
    col('leads').createIndex({ workspaceId: 1, adStatus: 1 }),
    col('adcheckbatches').createIndex({ workspaceId: 1, createdAt: -1 }),
    // the round history (Ad Tracker): a workspace's days (calendar), a round's results, one page's checks over time
    col('adresults').createIndex({ workspaceId: 1, day: 1 }),
    col('adresults').createIndex({ roundId: 1, status: 1 }),
    col('adresults').createIndex({ pageId: 1, at: -1 }),
    col('adresults').createIndex({ at: 1 }),
  ]);
}

/**
 * Once: every page gets its first ad status from what we already know, so nothing starts as "not checked"
 * that we have seen running:
 *   pages with collected ads → 'live' when they were collected in the last liveDays days, else 'ran' (seen running
 *     then, not checked since — due for a check), with the month history from those ads
 *   pages without any ad (pasted links) → not checked, due now (the automatic check takes them when it is on)
 */
export async function backfillAdStatus() {
  const flag = await col('settings').findOne({ _id: 'adcheck-backfill' });
  if (flag?.done) return 0;
  const ac = await getAdCheckSettings();
  const t0 = Date.now();
  let n = 0;
  let chunk = [];
  const flush = async () => {
    if (!chunk.length) return;
    const ids = chunk.map((p) => p.pageId);
    const per = await refreshAdHistory(ids);
    const ops = chunk.map((p) => {
      const seen = p.lastSeenAt ? new Date(p.lastSeenAt) : null;
      if (p.adCount > 0 && seen) {
        return {
          updateOne: {
            filter: { pageId: p.pageId, adCheckedAt: { $exists: false } },
            update: { $set: { adStatus: Date.now() - seen.getTime() <= ac.liveDays * DAY ? 'live' : 'ran', adsNow: Date.now() - seen.getTime() <= ac.liveDays * DAY ? per.get(p.pageId)?.lastCount || 0 : 0, adCheckedAt: seen, adMisses: 0, adDueAt: new Date(seen.getTime() + ac.liveDays * DAY), adEver: true } },
          },
        };
      }
      return { updateOne: { filter: { pageId: p.pageId, adCheckedAt: { $exists: false } }, update: { $set: { adDueAt: p.createdAt ? new Date(p.createdAt) : new Date() } } } };
    });
    await col('pages').bulkWrite(ops, { ordered: false });
    await syncAdFields(ids);
    n += chunk.length;
    chunk = [];
  };
  for await (const p of col('pages').find({ adCheckedAt: { $exists: false } }, { projection: { pageId: 1, adCount: 1, lastSeenAt: 1, createdAt: 1 } })) {
    chunk.push(p);
    if (chunk.length >= 500) await flush();
  }
  await flush();
  await col('settings').updateOne({ _id: 'adcheck-backfill' }, { $set: { done: true, at: new Date(), pages: n } }, { upsert: true });
  await log('info', `Ad check: first ad status set on ${n} pages from the ads already collected (${Math.round((Date.now() - t0) / 1000)} s)`);
  return n;
}

// ---------------- manual checks (a project, or every project) ----------------
/**
 * Queue the pages of a workspace's leads (one project, or all) for a check now. only: 'unchecked' (never checked)
 * or 'all'. Returns the batch.
 */
// ---------------- a category as a scope (Ad Tracker "Category") ----------------
// The category of a page is its first one: "Health/beauty · Medical & health" and "Health/beauty, Spa" are both
// Health/beauty. This matches leads, pages and adresults by that first category; 'No category' = none at all.
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const NO_CATEGORY = 'No category';
export function categoryFilter(category) {
  const c = String(category || '').trim().slice(0, 120);
  if (!c) return {};
  if (c === NO_CATEGORY) return { $or: [{ category: { $exists: false } }, { category: null }, { category: '' }] };
  return { category: new RegExp(`^\\s*${escRe(c)}\\s*(,| · |$)`) };
}
const catCache = new Map();
/** The first categories of an account's leads (one project or all), biggest first — for the category picker. */
export async function listCategories(ws, projectId = null) {
  const key = `${ws}|${projectId || ''}`;
  const hit = catCache.get(key);
  if (hit && Date.now() - hit.at < 5 * 60e3) return hit.v;
  const firstOf = (input, sep) => ({ $arrayElemAt: [{ $split: [input, sep] }, 0] });
  const rows = await col('leads')
    .aggregate([
      { $match: { workspaceId: ws, ...(projectId ? { projectIds: projectId } : {}) } },
      { $group: { _id: { $trim: { input: firstOf(firstOf({ $convert: { input: '$category', to: 'string', onError: '', onNull: '' } }, ','), ' · ') } }, n: { $sum: 1 } } },
      { $sort: { n: -1 } },
      { $limit: 2000 },
    ], { allowDiskUse: true })
    .toArray();
  const v = rows.map((r) => ({ name: r._id || NO_CATEGORY, leads: r.n }));
  catCache.set(key, { at: Date.now(), v });
  if (catCache.size > 200) catCache.delete(catCache.keys().next().value);
  return v;
}

// which leads a round takes: never checked ("No Ad Library data"), the ones with Ad Library data (live / ran /
// none — "check them again"), or all
export const ROUND_GROUPS = {
  unchecked: { adCheckedAt: { $exists: false } },
  checked: { adStatus: { $in: ['live', 'ran', 'none'] } },
  all: {},
};
export async function startAdCheckBatch({ ws, userId, projectId = null, only = 'unchecked', category = '' }) {
  category = String(category || '').trim().slice(0, 120);
  const leadFilter = { $and: [{ workspaceId: ws, ...(projectId ? { projectIds: projectId } : {}), ...(ROUND_GROUPS[only] || ROUND_GROUPS.unchecked) }, categoryFilter(category)] };
  const batchId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date();
  let total = 0;
  let chunk = [];
  const flush = async () => {
    if (!chunk.length) return;
    // a page somebody else already wants keeps its place in the line; this batch counts it too
    const r = await col('pages').updateMany({ pageId: { $in: chunk } }, [{ $set: { adWant: { $ifNull: ['$adWant', now] }, adWantBatch: batchId } }]);
    total += r.matchedCount;
    chunk = [];
  };
  for await (const l of col('leads').find(leadFilter, { projection: { pageId: 1 } })) {
    chunk.push(l.pageId);
    if (chunk.length >= 2000) await flush();
  }
  await flush();
  const doc = { _id: batchId, workspaceId: ws, userId, projectId, ...(category ? { category } : {}), only, total, createdAt: now, state: total ? 'running' : 'done' };
  await col('adcheckbatches').insertOne(doc);
  return doc;
}

/** A batch with its progress: done = its pages no longer waiting. Finishes itself when nothing is left. */
export async function batchStatus(b) {
  if (!b) return null;
  let left = 0;
  if (b.state === 'running') {
    left = await col('pages').countDocuments({ adWantBatch: b._id, adWant: { $ne: null } });
    if (!left) {
      b.state = 'done';
      b.doneAt = new Date();
      await col('adcheckbatches').updateOne({ _id: b._id }, { $set: { state: 'done', doneAt: b.doneAt } });
    }
  }
  if (b.state === 'stopped') left = b.left || 0; // stopped: the ones it never got to
  const out = {
    id: b._id, projectId: b.projectId ? String(b.projectId) : null, category: b.category || '', only: b.only, total: b.total, done: Math.max(0, b.total - left), state: b.state, createdAt: b.createdAt, doneAt: b.doneAt || null,
    // what this round found (its own results — the round history), next to the leads' status now (result)
    counts: Object.fromEntries(RESULT_STATUSES.map((k) => [k, b.counts?.[k] || 0])),
  };
  if (b.state !== 'running') out.result = await adStatusCounts(b.workspaceId, b.projectId, b.category || '');
  return out;
}

export async function cancelBatch(ws, id) {
  const b = await col('adcheckbatches').findOne({ _id: String(id), workspaceId: ws });
  if (!b) return null;
  const r = await col('pages').updateMany({ adWantBatch: b._id, adWant: { $ne: null }, adBusy: { $ne: true } }, { $set: { adWant: null } });
  const set = { state: 'stopped', doneAt: new Date(), left: r.modifiedCount };
  await col('adcheckbatches').updateOne({ _id: b._id }, { $set: set });
  return batchStatus({ ...b, ...set });
}

/** A workspace's rounds, newest first (one project or all) — each with what it found. */
export async function listRounds(ws, projectId = null, limit = 50, category = '') {
  const rows = await col('adcheckbatches').find({ workspaceId: ws, ...(projectId ? { projectId } : {}), ...(category ? { category } : {}) }).sort({ createdAt: -1 }).limit(limit).toArray();
  const out = [];
  for (const b of rows) {
    const st = await batchStatus(b);
    delete st.result; // the leads' status now is the same for every round — the page asks /ad-check/counts once
    out.push(st);
  }
  return out;
}

// ---------------- the Ad Tracker calendar ----------------
// Per day (Bangladesh time): the checks of this account's rounds by result (adresults), and the leads it found
// that day — with Ad Library data (seen in a search / checked) or without.
const WITH_DATA = ['live', 'ran', 'none'];
const nextMonth = (m) => {
  const [y, mo] = m.split('-').map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`;
};
async function resultMatch(ws, projectId, dayMatch, category = '') {
  const match = { workspaceId: ws, day: dayMatch, ...categoryFilter(category) };
  // a project: its pages' results (whichever round checked them — a round of all projects counts too)
  if (projectId) match.pageId = { $in: await col('leads').distinct('pageId', { workspaceId: ws, projectIds: projectId }) };
  return match;
}
async function foundPerDay(ws, projectId, from, to, category = '') {
  const rows = await col('leads')
    .aggregate([
      { $match: { workspaceId: ws, createdAt: { $gte: from, $lt: to }, ...(projectId ? { projectIds: projectId } : {}), ...categoryFilter(category) } },
      { $group: { _id: { d: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: '+06:00' } }, w: { $in: [{ $ifNull: ['$adStatus', ''] }, WITH_DATA] } }, n: { $sum: 1 } } },
    ])
    .toArray();
  return rows.map((r) => ({ day: r._id.d, key: r._id.w ? 'newWith' : 'newWithout', n: r.n }));
}

/** One month ('YYYY-MM'): { days: { 'YYYY-MM-DD': { live, ran, none, noid, failed, newWith, newWithout } }, totals }. */
export async function adCalendar(ws, month, projectId = null, category = '') {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) month = bdDay(new Date()).slice(0, 7);
  const first = `${month}-01`;
  const after = `${nextMonth(month)}-01`;
  const days = {};
  const totals = {};
  const add = (d, k, n) => {
    (days[d] ||= {})[k] = (days[d][k] || 0) + n;
    totals[k] = (totals[k] || 0) + n;
  };
  const checks = await col('adresults')
    .aggregate([{ $match: await resultMatch(ws, projectId, { $gte: first, $lt: after }, category) }, { $group: { _id: { d: '$day', s: '$status' }, n: { $sum: 1 } } }])
    .toArray();
  for (const r of checks) add(r._id.d, r._id.s, r.n);
  for (const r of await foundPerDay(ws, projectId, new Date(`${first}T00:00:00+06:00`), new Date(`${after}T00:00:00+06:00`), category)) add(r.day, r.key, r.n);
  return { month, days, totals, today: bdDay(new Date()) };
}

/** One day: its rounds and their results, the pages checked (up to 300), the leads found. */
export async function adCalendarDay(ws, day, projectId = null, category = '') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) day = bdDay(new Date());
  const match = await resultMatch(ws, projectId, day, category);
  const [byRound, rows] = await Promise.all([
    col('adresults').aggregate([{ $match: match }, { $group: { _id: { r: '$roundId', s: '$status' }, n: { $sum: 1 } } }]).toArray(),
    col('adresults').find(match, { projection: { pageId: 1, status: 1, adsNow: 1, category: 1, at: 1, roundId: 1 } }).sort({ at: -1 }).limit(300).toArray(),
  ]);
  const counts = {};
  const roundCounts = new Map();
  for (const r of byRound) {
    counts[r._id.s] = (counts[r._id.s] || 0) + r.n;
    const c = roundCounts.get(r._id.r) || {};
    c[r._id.s] = (c[r._id.s] || 0) + r.n;
    roundCounts.set(r._id.r, c);
  }
  const roundDocs = await col('adcheckbatches').find({ _id: { $in: [...roundCounts.keys()].filter(Boolean) } }, { projection: { createdAt: 1, only: 1, projectId: 1, total: 1, state: 1 } }).toArray();
  const rounds = roundDocs
    .map((b) => ({ id: b._id, createdAt: b.createdAt, only: b.only, projectId: b.projectId ? String(b.projectId) : null, total: b.total, state: b.state, counts: roundCounts.get(b._id) }))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const leads = new Map(
    (await col('leads').find({ workspaceId: ws, pageId: { $in: [...new Set(rows.map((r) => r.pageId))] } }, { projection: { pageId: 1, pageName: 1, pageUrl: 1, category: 1 } }).toArray()).map((l) => [l.pageId, l]),
  );
  const pages = rows.map((r) => ({
    pageId: r.pageId, name: leads.get(r.pageId)?.pageName || r.pageId, url: leads.get(r.pageId)?.pageUrl || '', category: r.category || leads.get(r.pageId)?.category || '',
    status: r.status, adsNow: r.adsNow, at: r.at,
  }));
  const from = new Date(`${day}T00:00:00+06:00`);
  const found = {};
  for (const r of await foundPerDay(ws, projectId, from, new Date(from.getTime() + 86400e3), category)) found[r.key] = (found[r.key] || 0) + r.n;
  const checked = Object.values(counts).reduce((a, b) => a + b, 0);
  return { day, counts, checked, rounds, pages, morePages: Math.max(0, checked - pages.length), found: { with: found.newWith || 0, without: found.newWithout || 0 } };
}

// ---------------- the Ad Tracker analysis ----------------
// From every lead's month history (adHistory: ads running per month, the last 24 months) and its category:
// ads and advertisers per month, per category, and per category per month — for a month range, one category,
// one project. A category like "Clothing (Brand), Shopping & retail" or "Health/beauty · Medical & health" counts
// under its first part.
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const analysisCache = new Map(); // key → { at, v } (2 minutes)
const monthsBetween = (from, to) => {
  const out = [];
  for (let m = from; m <= to && out.length < 36; m = nextMonth(m)) out.push(m);
  return out;
};
export async function adAnalysis(ws, { from = '', to = '', category = '', projectId = null } = {}) {
  const now = bdDay(new Date()).slice(0, 7);
  if (!MONTH_RE.test(to) || to > now) to = now;
  if (!MONTH_RE.test(from) || from > to) from = monthsBetween(shiftMonths(to, -11), to)[0];
  const months = monthsBetween(from, to);
  from = months[0];
  category = String(category || '').trim().slice(0, 120);
  const key = JSON.stringify([String(ws), from, to, category, String(projectId || '')]);
  const hit = analysisCache.get(key);
  if (hit && Date.now() - hit.at < 120e3) return hit.v;

  // Facebook joins several categories with "," or " · " ("Health/beauty · Medical & health") — the first one counts
  const firstOf = (input, sep) => ({ $arrayElemAt: [{ $split: [input, sep] }, 0] });
  const catExpr = {
    $let: {
      vars: { c: { $trim: { input: firstOf(firstOf({ $convert: { input: '$category', to: 'string', onError: '', onNull: '' } }, ','), ' · ') } } },
      in: { $cond: [{ $eq: ['$$c', ''] }, 'No category', '$$c'] },
    },
  };
  const inRange = { $filter: { input: { $ifNull: ['$adHistory', []] }, as: 'h', cond: { $and: [{ $gte: ['$$h.m', from] }, { $lte: ['$$h.m', to] }] } } };
  const base = [
    { $match: { workspaceId: ws, ...(projectId ? { projectIds: projectId } : {}) } },
    { $project: { _id: 1, cat: catExpr, st: { $ifNull: ['$adStatus', 'unchecked'] }, hist: inRange } },
    { $addFields: { adsIn: { $sum: '$hist.n' } } },
  ];
  const pick = category ? [{ $match: { cat: category } }] : []; // the chosen category (every branch but the filter's list)
  const [res] = await col('leads')
    .aggregate(
      [
        ...base,
        {
          $facet: {
            // every category of the leads in view (the filter's list) — before the category filter
            allCats: [{ $group: { _id: '$cat', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 300 }],
            status: [...pick, { $group: { _id: '$st', n: { $sum: 1 } } }],
            cats: [
              ...pick,
              { $group: { _id: '$cat', leads: { $sum: 1 }, live: { $sum: { $cond: [{ $eq: ['$st', 'live'] }, 1, 0] } }, advertisers: { $sum: { $cond: [{ $gt: ['$adsIn', 0] }, 1, 0] } }, ads: { $sum: '$adsIn' } } },
              { $sort: { ads: -1, leads: -1 } },
            ],
            catMonth: [...pick, { $unwind: '$hist' }, { $group: { _id: { c: '$cat', m: '$hist.m' }, ads: { $sum: '$hist.n' }, advertisers: { $sum: 1 } } }],
          },
        },
      ],
      { allowDiskUse: true },
    )
    .toArray();
  const p = res;
  const status = { live: 0, ran: 0, none: 0, unchecked: 0 };
  for (const r of p.status) status[r._id in status ? r._id : 'unchecked'] += r.n;
  const leads = Object.values(status).reduce((a, b) => a + b, 0);
  const perMonth = new Map(months.map((m) => [m, { m, ads: 0, advertisers: 0 }]));
  for (const r of p.catMonth) {
    const x = perMonth.get(r._id.m);
    if (x) {
      x.ads += r.ads;
      x.advertisers += r.advertisers;
    }
  }
  // the biggest 5 categories (by ads in the range) month by month, the rest as "Other"
  const top = p.cats.filter((c) => c.ads > 0).slice(0, 5).map((c) => c._id);
  const stacked = months.map((m) => ({ m, parts: Object.fromEntries([...top, 'Other'].map((c) => [c, 0])) }));
  const at = new Map(stacked.map((s) => [s.m, s]));
  for (const r of p.catMonth) {
    const s = at.get(r._id.m);
    if (s) s.parts[top.includes(r._id.c) ? r._id.c : 'Other'] += r.ads;
  }
  const v = {
    from, to, category, months,
    totals: {
      leads, ...status, withData: status.live + status.ran + status.none,
      categories: p.cats.length,
      advertisers: p.cats.reduce((n, c) => n + c.advertisers, 0),
      ads: p.cats.reduce((n, c) => n + c.ads, 0),
    },
    perMonth: [...perMonth.values()],
    categories: p.cats.slice(0, 50).map((c) => ({ name: c._id, leads: c.leads, live: c.live, advertisers: c.advertisers, ads: c.ads })),
    moreCategories: Math.max(0, p.cats.length - 50),
    stacked: { series: [...top, ...(p.cats.length > top.length ? ['Other'] : [])], months: stacked },
    allCategories: res.allCats.map((c) => ({ name: c._id, leads: c.n })),
  };
  analysisCache.set(key, { at: Date.now(), v });
  if (analysisCache.size > 200) analysisCache.delete(analysisCache.keys().next().value);
  return v;
}
function shiftMonths(m, by) {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1 + by, 1)).toISOString().slice(0, 7);
}

// ---------------- comparing two rounds ----------------
// Round A (earlier) and round B (later) of the same account, page by page (adresults — each round's own results):
//   started    no ads in A (ran / none) → running ads in B
//   stopped    running in A → no ads in B
//   continued  running in both (with the change in ads now)
//   quiet      no ads in both
//   notCompared  checked in only one of them, or one check could not tell (no Ad Library page, failed)
export const COMPARE_GROUPS = ['started', 'stopped', 'continued', 'quiet', 'notCompared'];
async function comparePipeline(ws, a, b) {
  const pick = (r) => ({ $arrayElemAt: [{ $filter: { input: '$items', cond: { $eq: ['$$this.r', r] } } }, -1] });
  const known = (x) => ({ $in: [`${x}.s`, ['live', 'ran', 'none']] });
  return [
    { $match: { workspaceId: ws, roundId: { $in: [a, b] } } },
    { $sort: { at: 1 } },
    { $group: { _id: '$pageId', items: { $push: { r: '$roundId', s: '$status', n: '$adsNow', c: '$category' } } } },
    { $project: { A: pick(a), B: pick(b) } },
    {
      $addFields: {
        cat: { $ifNull: ['$B.c', { $ifNull: ['$A.c', ''] }] },
        aN: { $ifNull: ['$A.n', 0] },
        bN: { $ifNull: ['$B.n', 0] },
        g: {
          $switch: {
            branches: [
              { case: { $not: [{ $and: [known('$A'), known('$B')] }] }, then: 'notCompared' },
              { case: { $and: [{ $eq: ['$A.s', 'live'] }, { $eq: ['$B.s', 'live'] }] }, then: 'continued' },
              { case: { $eq: ['$B.s', 'live'] }, then: 'started' },
              { case: { $eq: ['$A.s', 'live'] }, then: 'stopped' },
            ],
            default: 'quiet',
          },
        },
      },
    },
  ];
}
async function roundsOf(ws, a, b) {
  const docs = await col('adcheckbatches').find({ _id: { $in: [String(a), String(b)] }, workspaceId: ws }).toArray();
  const A = docs.find((d) => d._id === String(a));
  const B = docs.find((d) => d._id === String(b));
  if (!A || !B || A._id === B._id) throw Object.assign(new Error('Choose two different rounds of this account'), { status: 400 });
  // always earlier → later
  return new Date(A.createdAt) <= new Date(B.createdAt) ? [A, B] : [B, A];
}
const catFirst = (c) => String(c || '').split(',')[0].split(' · ')[0].trim() || 'No category';

/** The two rounds side by side: counts per group, the categories that started / stopped, one group's pages. */
export async function compareRounds(ws, aId, bId, { group = 'started', page = 1, per = 50 } = {}) {
  const [A, B] = await roundsOf(ws, aId, bId);
  if (!COMPARE_GROUPS.includes(group)) group = 'started';
  per = Math.min(200, Math.max(1, Number(per) || 50));
  page = Math.max(1, Number(page) || 1);
  const [res] = await col('adresults')
    .aggregate(
      [
        ...(await comparePipeline(ws, A._id, B._id)),
        {
          $facet: {
            groups: [{ $group: { _id: '$g', n: { $sum: 1 }, aAds: { $sum: '$aN' }, bAds: { $sum: '$bN' } } }],
            cats: [{ $match: { g: { $in: ['started', 'stopped'] } } }, { $group: { _id: { g: '$g', c: '$cat' }, n: { $sum: 1 } } }],
            list: [{ $match: { g: group } }, { $sort: { bN: -1, aN: -1, _id: 1 } }, { $skip: (page - 1) * per }, { $limit: per }],
          },
        },
      ],
      { allowDiskUse: true },
    )
    .toArray();
  const groups = Object.fromEntries(COMPARE_GROUPS.map((g) => [g, { n: 0, aAds: 0, bAds: 0 }]));
  for (const r of res.groups) groups[r._id] = { n: r.n, aAds: r.aAds, bAds: r.bAds };
  // categories: the first part ("Health/beauty · Medical & health" → Health/beauty), the biggest 12 per side
  const cats = { started: new Map(), stopped: new Map() };
  for (const r of res.cats) {
    const m = cats[r._id.g];
    const k = catFirst(r._id.c);
    m.set(k, (m.get(k) || 0) + r.n);
  }
  const topCats = (m) => [...m].sort((x, y) => y[1] - x[1]).slice(0, 12).map(([name, n]) => ({ name, n }));
  const leads = new Map(
    (await col('leads').find({ workspaceId: ws, pageId: { $in: res.list.map((x) => x._id) } }, { projection: { pageId: 1, pageName: 1, pageUrl: 1, category: 1 } }).toArray()).map((l) => [l.pageId, l]),
  );
  const round = (d) => ({ id: d._id, createdAt: d.createdAt, only: d.only, projectId: d.projectId ? String(d.projectId) : null, total: d.total, state: d.state });
  return {
    a: round(A), b: round(B), groups,
    categories: { started: topCats(cats.started), stopped: topCats(cats.stopped) },
    group, page, pages: Math.max(1, Math.ceil(groups[group].n / per)),
    rows: res.list.map((x) => ({
      pageId: x._id, name: leads.get(x._id)?.pageName || x._id, url: leads.get(x._id)?.pageUrl || '', category: x.cat || leads.get(x._id)?.category || '',
      a: x.A ? { status: x.A.s, ads: x.A.n } : null, b: x.B ? { status: x.B.s, ads: x.B.n } : null,
    })),
  };
}

/** One group of a comparison as CSV rows (up to 100,000). */
export async function compareRoundsRows(ws, aId, bId, group) {
  const [A, B] = await roundsOf(ws, aId, bId);
  const rows = await col('adresults')
    .aggregate([...(await comparePipeline(ws, A._id, B._id)), ...(COMPARE_GROUPS.includes(group) ? [{ $match: { g: group } }] : []), { $sort: { bN: -1, aN: -1 } }, { $limit: 100000 }], { allowDiskUse: true })
    .toArray();
  const leads = new Map();
  for (let i = 0; i < rows.length; i += 5000) {
    const ids = rows.slice(i, i + 5000).map((x) => x._id);
    for (const l of await col('leads').find({ workspaceId: ws, pageId: { $in: ids } }, { projection: { pageId: 1, pageName: 1, pageUrl: 1, category: 1, phones: 1, emails: 1, website: 1 } }).toArray()) leads.set(l.pageId, l);
  }
  return { a: A, b: B, rows: rows.map((x) => ({ ...x, lead: leads.get(x._id) || {} })) };
}

/** How many of the leads (one project or all) are live / ran / none / not checked. */
export async function adStatusCounts(ws, projectId = null, category = '') {
  const rows = await col('leads')
    .aggregate([{ $match: { workspaceId: ws, ...(projectId ? { projectIds: projectId } : {}), ...categoryFilter(category) } }, { $group: { _id: { $ifNull: ['$adStatus', 'unchecked'] }, n: { $sum: 1 } } }])
    .toArray();
  const out = { live: 0, ran: 0, none: 0, unchecked: 0 };
  for (const r of rows) out[r._id in out ? r._id : 'unchecked'] += r.n;
  return out;
}

/** Admin: what the checker is doing. */
export async function adCheckOverview() {
  const now = new Date();
  const [settings, todayDoc, wanting, dueNow, status, recent] = await Promise.all([
    getAdCheckSettings(),
    col('adcheckdays').findOne({ _id: today() }),
    col('pages').countDocuments({ adWant: { $ne: null } }),
    col('pages').countDocuments({ adDueAt: { $ne: null, $lte: now } }),
    col('pages').aggregate([{ $group: { _id: { $ifNull: ['$adStatus', 'unchecked'] }, n: { $sum: 1 } } }]).toArray(),
    col('adcheckdays').find({}).sort({ _id: -1 }).limit(14).toArray(),
  ]);
  const pages = { live: 0, ran: 0, none: 0, unchecked: 0 };
  for (const r of status) pages[r._id in pages ? r._id : 'unchecked'] += r.n;
  const s = await getSettings();
  const own = adCheckPool(s);
  return {
    settings,
    // the engine's IPs: its own (set aside for it) or shared with the searches; what the main engine keeps
    engine: { own: own.own, ips: own.pool.length, reserve: Number(s.adCheckReserve) || 0, mainIps: proxyPool(s).length, lanes: own.own ? ownLanes(settings, own.pool.length) : settings.lanes },
    running: await col('pages').countDocuments({ adBusy: true }),
    today: { auto: todayDoc?.auto || 0, manual: todayDoc?.manual || 0, failed: todayDoc?.failed || 0 },
    waiting: { manual: wanting, due: dueNow },
    pages,
    days: recent.map((d) => ({ day: d._id, auto: d.auto || 0, manual: d.manual || 0, failed: d.failed || 0, live: d.status?.live || 0 })).reverse(),
  };
}

// keep the checker's own housekeeping in one place
export async function adCheckHousekeeping() {
  await freeStuckAdChecks();
  // day counters older than 60 days are not shown anywhere
  await col('adcheckdays').deleteMany({ _id: { $lt: new Date(Date.now() - 60 * DAY).toISOString().slice(0, 10) } });
  // the rounds and their results are the Ad Tracker's history: kept for KEEP_RESULTS_DAYS (a year and a bit)
  await col('adcheckbatches').deleteMany({ createdAt: { $lt: new Date(Date.now() - KEEP_RESULTS_DAYS * DAY) } });
  await col('adresults').deleteMany({ at: { $lt: new Date(Date.now() - KEEP_RESULTS_DAYS * DAY) } });
}
