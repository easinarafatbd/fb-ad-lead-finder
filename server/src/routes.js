// API for logged-in users. Everything is limited to the user's own workspace (req.ws).
import crypto from 'node:crypto';
import { once } from 'node:events';
import express from 'express';
import { activity, col, httpError } from './db.js';
import { createExtensionKey, isAdmin } from './auth.js';
import { clampMaxAds, getSettings, getWsSettings, updateSettings, updateWsSettings } from './settings.js';
import { CONTACT_KINDS, OVERRIDABLE, STATUSES, buildFilter, countLeads, ingestAds, leadsCursor, refreshSx, syncLeads } from './leads.js';
import { pullSheet, syncSheet, testSheet } from './sheets.js';
import { deleteLeads, ensureProject, oid, projectStats, queuePages, stopPages } from './projects.js';
import { memo } from './memo.js';
import { isOutdated, worker as workerState, workerInfo } from './worker-state.js';
import { checkLinks, importLinks, previewLinks } from './linkImport.js';
import { currentExport, exportStatus, sendExport, startExportJob, startExportSweep, writeLeadsCsv, writeLeadsXlsx } from './exportJobs.js';
import { controlDrip, createDrip, listDrips, previewFile } from './linkDrip.js';
import { insightsList, insightsView, leadsInsights } from './insights.js';
import { sendInsightsWorkbook } from './insightsExcel.js';
import { allProxies, forgetOldProxies, isBadIp, proxyGroups, proxyPool, proxyStatus } from './proxies.js';
import { getPc, listPcs, pcName, pcNames, updatePc } from './pcs.js';
import { accountOf, hasCredits, lockedCount, requireInsights, requirePerk, viewLeads } from './billing.js';
import { listInbox, markRead, unreadCount } from './inbox.js';
import { getSmtp, parseRecipients, prefsOf, saveSmtp, sendTest, smtpPublic, smtpReady, vapidKeys } from './notify.js';
import { MIN_COLLECT_VERSION, canCollect, serverReads } from './worker.js';
import { engineLive } from './engineLive.js';
import { END_REASONS, isTeamWorkspace, kickAdlibCollector, serverCollectsFor } from './adlibCollector.js';
import { engineHealth } from './health.js';
import { markExport, myOnboarding, recordOnboarding } from './onboarding.js';
import { adLibraryUrl, cleanAdFilters, cleanEmails, startOfToday, uniq, uniqPhones, urlKeyOf } from './util.js';

const r = express.Router();
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).then((out) => out !== undefined && !res.headersSent && res.json(out)).catch(next);

const computeJobVisibility = (j = {}) => {
  const adsSeen = j.adsSeen || 0;
  const maxAds = j.maxAds || 20000;
  const rawTotal =
    j.totalResults != null
      ? Math.max(j.totalResults, adsSeen)
      : j.phase === 'collected' && adsSeen > 0 && adsSeen < maxAds
        ? j.captured || adsSeen
        : null;
  const targetAds = rawTotal != null && rawTotal > 0 ? Math.min(maxAds, rawTotal) : maxAds;
  const remainingAds = j.phase === 'collecting' ? Math.max(0, targetAds - adsSeen) : 0;
  return { totalResults: rawTotal, targetAds, remainingAds };
};

const jobDTO = (j) => ({
  ...j,
  id: String(j._id),
  _id: undefined,
  workspaceId: undefined,
  userId: undefined,
  pageIds: undefined,
  collectCursor: undefined,
  pageCount: (j.pageIds || []).length,
  endReasonText: END_REASONS[j.endReason] || undefined,
  ...computeJobVisibility(j),
});
const visitsToday = () => col('pages').countDocuments({ lastAttemptAt: { $gte: startOfToday() } });
/** When the worker is taking a break after a Facebook login wall: the time it continues, else null. */
const activeCooldown = (s) => (s.cooldownUntil && new Date(s.cooldownUntil) > new Date() ? s.cooldownUntil : null);

/**
 * Daily search limit per workspace (admins have none). Uses up `n` searches of today's allowance in one
 * atomic step — a counter on the workspace, so deleting searches doesn't give them back and parallel
 * requests can't slip past the limit.
 */
export async function checkSearchQuota(req, n) {
  if (isAdmin(req)) return;
  // the plan decides (billing.js): an email to verify first, credits left, searches per day
  if (req.user && req.user.emailVerified === false) throw httpError(403, 'Verify your email address first — we sent you a link (Settings → Account to send it again).');
  const acc = await accountOf(req.ws);
  if (!hasCredits(acc)) throw httpError(402, 'You have no credits left. Buy credits or upgrade your plan (Billing) to search again.');
  const day = startOfToday().toISOString();
  await col('workspaces').updateOne({ _id: req.ws, 'usage.day': { $ne: day } }, { $set: { usage: { day, searches: 0 } } });
  const limit = acc.searchesPerDay;
  const ok = await col('workspaces').findOneAndUpdate(
    { _id: req.ws, 'usage.day': day, $expr: { $lte: [{ $add: ['$usage.searches', n] }, limit] } },
    { $inc: { 'usage.searches': n } },
  );
  if (!ok) {
    const used = (await col('workspaces').findOne({ _id: req.ws }, { projection: { usage: 1 } }))?.usage?.searches || 0;
    throw httpError(429, `Daily search limit of your plan reached (${used} of ${limit} used today). Try again tomorrow, or upgrade your plan.`);
  }
}

// ---------------- stats ----------------
// "Pages read today" opened up: the same pages, split by the search (keyword) they came from. Each page counts
// for the newest search that found it, so the rows add up to exactly the total in the sidebar.
r.get('/stats/today', ah(async (req) => {
  const today = startOfToday();
  if (!isAdmin(req)) {
    // a customer: the pages read for them today (each one = 1 credit), by keyword
    const rows = await col('leads')
      .aggregate([
        { $match: { workspaceId: req.ws, chargedAt: { $gte: today } } },
        {
          $group: {
            _id: { $arrayElemAt: ['$keywords', 0] },
            pages: { $sum: 1 },
            contacts: { $sum: { $cond: [{ $or: [{ $gt: [{ $size: { $ifNull: ['$phones', []] } }, 0] }, { $gt: [{ $size: { $ifNull: ['$emails', []] } }, 0] }, { $gt: [{ $size: { $ifNull: ['$whatsapp', []] } }, 0] }] }, 1, 0] } },
            projectId: { $first: { $arrayElemAt: ['$projectIds', 0] } },
          },
        },
        { $sort: { pages: -1 } },
      ])
      .toArray();
    return {
      total: rows.reduce((a, x) => a + x.pages, 0),
      keywords: rows.map((x) => ({ keyword: x._id || '—', country: '', projectId: x.projectId ? String(x.projectId) : null, pages: x.pages, contacts: x.contacts, failed: 0 })),
      other: null,
    };
  }
  // the admin: their own account's searches ("admin"), or everybody else's ("customers"), one side at a time (?who=)
  const who = req.query.who === 'customers' ? 'customers' : 'admin';
  const [pages, jobs] = await Promise.all([
    col('pages')
      .find({ lastAttemptAt: { $gte: today } })
      .project({ pageId: 1, scrapeStatus: 1, phones: 1, emails: 1, whatsapp: 1, lastAttemptAt: 1 })
      .toArray(),
    col('jobs')
      .find({ createdAt: { $gte: new Date(today.getTime() - 14 * 86400e3) } })
      .sort({ createdAt: 1 })
      .project({ keyword: 1, country: 1, pageIds: 1, workspaceId: 1, projectId: 1, phase: 1, createdAt: 1, startedAt: 1, collectedAt: 1, stoppedAt: 1, captured: 1, adsSeen: 1 })
      .toArray(),
  ]);
  const mine = String(req.ws);
  const sideOf = (j) => (String(j.workspaceId) === mine ? 'admin' : 'customers');
  const owner = new Map(); // pageId → job (the newest one wins)
  for (const j of jobs) for (const p of j.pageIds || []) owner.set(p, j);
  const sides = { admin: { pages: 0, contacts: 0 }, customers: { pages: 0, contacts: 0 } };
  const rows = new Map();
  const other = { pages: 0, contacts: 0 };
  // a customer's keyword is kept apart per account; the admin's own keywords by keyword
  const rowOf = (j) => {
    const key = `${who === 'customers' ? String(j.workspaceId) : ''}|${j.keyword.trim().toLowerCase()}|${j.country}`;
    if (!rows.has(key)) rows.set(key, { keyword: j.keyword.trim(), country: j.country, projectId: j.projectId ? String(j.projectId) : null, workspaceId: j.workspaceId, jobs: new Map(), pages: 0, contacts: 0, failed: 0, readTimes: [] });
    const r2 = rows.get(key);
    r2.jobs.set(String(j._id), j); // the same keyword searched again → every one of its searches counts for the time
    return r2;
  };
  // every search of today (or still running) is listed, even before — or without — a new page read for it
  for (const j of jobs) {
    if (sideOf(j) !== who || !j.keyword) continue;
    if (j.phase === 'collecting' || j.phase === 'queued' || j.createdAt >= today || (j.startedAt && j.startedAt >= today)) rowOf(j);
  }
  for (const p of pages) {
    const has = (p.phones?.length || p.emails?.length || p.whatsapp?.length) ? 1 : 0;
    const j = owner.get(p.pageId);
    // a page no recent search owns: counted with the admin (their own older searches, mostly)
    const side = j ? sideOf(j) : 'admin';
    sides[side].pages++;
    sides[side].contacts += has;
    if (side !== who) continue;
    if (!j) {
      other.pages++;
      other.contacts += has;
      continue;
    }
    const r2 = rowOf(j);
    r2.pages++;
    r2.contacts += has;
    if (p.scrapeStatus === 'failed') r2.failed++;
    if (p.lastAttemptAt) r2.readTimes.push(new Date(p.lastAttemptAt).getTime());
  }
  const names = new Map();
  if (who === 'customers') {
    const ids = [...new Set([...rows.values()].map((x) => String(x.workspaceId)))].map(oid).filter(Boolean);
    for (const w of await col('workspaces').find({ _id: { $in: ids } }).project({ name: 1 }).toArray()) names.set(String(w._id), w.name);
  }
  const now = Date.now();
  const sec = (a, b) => (a && b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 1000)) : null);
  const list = [...rows.values()]
    .map(({ jobs: js, workspaceId, readTimes, ...x }) => {
      // The real time the keyword's own searches took (one keyword can be searched more than once):
      //   ads     = first search started → last search finished collecting in the Ad Library
      //   reading = first → last page read AFTER the search started. A page read earlier (for another keyword,
      //             or before) is already known: it cost this search no time, so it is not counted.
      //   total   = first search started → whichever ended last (now, while it still runs)
      const all = [...js.values()];
      const t = (d) => (d ? new Date(d).getTime() : null);
      const collecting = all.some((j) => j.phase === 'collecting');
      const waiting = !collecting && all.some((j) => j.phase === 'queued');
      // a search still waiting in the queue has not started: its time starts when it does
      const starts = all.map((j) => t(j.startedAt || (j.phase !== 'queued' ? j.createdAt : null))).filter(Boolean);
      const latest = Math.max(...all.map((j) => t(j.startedAt || j.createdAt) || 0));
      const ends = all.map((j) => t(j.collectedAt || j.stoppedAt) ?? (j.phase === 'collecting' ? now : null)).filter(Boolean);
      // An older search's start time could be reset when it went back to the queue (a retry, a restart). Its
      // own pages being read after it was created, but before that start, show it really ran from then.
      const created = Math.min(...all.map((j) => t(j.createdAt) || Infinity));
      const earlyRead = readTimes.filter((r) => r >= created);
      const start = starts.length ? Math.min(...starts, ...earlyRead) : null;
      const collectEnd = ends.length ? Math.max(...ends) : null;
      const own = start ? readTimes.filter((r) => r >= start) : [];
      const firstRead = own.length ? Math.min(...own) : null;
      const lastRead = own.length ? Math.max(...own) : null;
      const reading = !!lastRead && now - lastRead < 3 * 60e3;
      const readEnd = reading ? now : lastRead;
      const end = Math.max(collectEnd || 0, readEnd || 0, collecting ? now : 0);
      return {
        ...x,
        account: who === 'customers' ? names.get(String(workspaceId)) || '—' : undefined,
        searches: all.length,
        found: new Set(all.flatMap((j) => j.pageIds || [])).size, // pages the search found (most already known)
        running: collecting || reading,
        waiting,
        latest,
        startedAt: start ? new Date(start) : null,
        ads: all.reduce((a, j) => a + (j.captured ?? j.adsSeen ?? 0), 0),
        collectSec: start && collectEnd ? sec(start, collectEnd) : null,
        readSec: firstRead ? sec(firstRead, readEnd) : null,
        newPages: own.length, // read for this search; the rest were already known
        totalSec: start && end ? sec(start, end) : null,
      };
    })
    // the newest search on top: running ones first, then by when they started (most recent first)
    .sort((a, b) => b.running - a.running || b.latest - a.latest)
    .map(({ latest, ...x }) => x);
  return { who, sides, total: sides[who].pages, keywords: list, other: other.pages ? other : null };
}));

// The big totals (all leads, with email, with phone, contacted) read every lead of the account. The dashboard
// asks for /stats every few seconds from every open tab, so they are counted at most once a minute per account.
const bigCounts = new Map();
async function slowTotals(ws) {
  const hit = bigCounts.get(String(ws));
  if (hit && Date.now() - hit.at < 60e3) return hit.value;
  const L = col('leads');
  const since = new Date(Date.now() - 15 * 86400e3); // a day spare: the days are counted in Dhaka time below
  const [total, withEmail, withPhone, contacted, adLive, days] = await Promise.all([
    L.countDocuments({ workspaceId: ws }),
    L.countDocuments({ workspaceId: ws, 'emails.0': { $exists: true } }),
    L.countDocuments({ workspaceId: ws, $or: [{ 'phones.0': { $exists: true } }, { 'whatsapp.0': { $exists: true } }] }),
    L.countDocuments({ workspaceId: ws, status: { $nin: ['New', null] } }),
    L.countDocuments({ workspaceId: ws, adStatus: 'live' }), // running ads now (adCheck.js), from its index
    // new leads per day, the last 14 days (Home's chart) — from the createdAt index
    L.aggregate([
      { $match: { workspaceId: ws, createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Dhaka' } }, n: { $sum: 1 } } },
    ]).toArray(),
  ]);
  const byDay = new Map(days.map((d) => [d._id, d.n]));
  const trend = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(Date.now() - (13 - i) * 86400e3).toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
    return { d, n: byDay.get(d) || 0 };
  });
  const value = { total, withEmail, withPhone, contacted, adLive, trend };
  bigCounts.set(String(ws), { at: Date.now(), value });
  if (bigCounts.size > 5000) bigCounts.clear();
  return value;
}

// the header counter asks every few seconds from every open tab: the same answer for 4 s, one count for tabs
// asking at the same moment (memo.js)
r.get('/stats', ah((req) => memo(`stats:${req.user._id}:${req.ws}`, 4e3, () => statsOf(req))));
async function statsOf(req) {
  const ws = req.ws;
  const L = col('leads');
  const today = startOfToday();
  const [{ total, withEmail, withPhone, contacted, adLive, trend }, pending, failed, scrapedToday, queuedJobs, collecting, visits, settings] = await Promise.all([
    slowTotals(ws),
    L.countDocuments({ workspaceId: ws, scrapeStatus: { $in: ['pending', 'working'] } }),
    L.countDocuments({ workspaceId: ws, scrapeStatus: 'failed' }),
    L.countDocuments({ workspaceId: ws, scrapedAt: { $gte: today } }),
    col('jobs').countDocuments({ workspaceId: ws, phase: 'queued' }),
    col('jobs').countDocuments({ workspaceId: ws, phase: 'collecting' }),
    visitsToday(),
    getSettings(),
  ]);
  const active = collecting + queuedJobs + pending > 0;
  let activeName = '';
  if (active) {
    const job = await col('jobs').findOne({ workspaceId: ws, phase: { $in: ['collecting', 'queued'] } }, { sort: { phase: 1, createdAt: 1 } });
    if (job) activeName = job.keyword;
    else {
      const lead = await L.findOne({ workspaceId: ws, scrapeStatus: { $in: ['working', 'pending'] } }, { sort: { scrapeStatus: -1, createdAt: 1 }, projection: { projectIds: 1 } });
      const p = lead?.projectIds?.[0] ? await col('projects').findOne({ _id: lead.projectIds[0] }, { projection: { name: 1 } }) : null;
      activeName = p?.name || '';
    }
  }
  const admin = isAdmin(req);
  // a customer: pages read for THEM today (= credits used today), and their own extension
  const myToday = admin ? 0 : await L.countDocuments({ workspaceId: ws, chargedAt: { $gte: today } });
  const myPc = admin ? null : await col('pcs').findOne({ workspaceId: ws }, { sort: { lastSeen: -1 } });
  // the extension that would take this account's searches is too old to get any (worker.js MIN_COLLECT_VERSION)
  const pcOwner = admin ? { $or: [{ workspaceId: ws }, { workspaceId: null }] } : { workspaceId: ws };
  const latestPcs = await col('pcs').find({ ...pcOwner, lastSeen: { $gt: new Date(Date.now() - 5 * 60e3) } }).project({ version: 1, waitWhy: 1, waitUntil: 1, takeQueue: 1 }).toArray();
  // the computer that runs this account's searches is taking a break (worker.js: gap between searches / rest)
  const waiting = latestPcs.find((p) => p.takeQueue !== false && p.waitWhy && p.waitUntil && new Date(p.waitUntil) > new Date());
  // the team's searches are collected on the server; a customer's in their own Chrome
  const srvCollect = await serverCollectsFor(settings, ws);
  const updateNeeded = !srvCollect && latestPcs.length > 0 && !latestPcs.some((p) => canCollect(p.version));
  // a customer's own computer on an older extension than the latest (it still works) — their own reminder
  const myOld = admin ? [] : latestPcs.filter((p) => isOutdated(p.version));
  // a customer out of credits: their searches are paused (billing.js pauseForCredits) until credits are added
  const acct = await accountOf(ws);
  const noCredits = !acct.unlimited && acct.credits <= -acct.overdraft;
  const creditPaused = noCredits ? await col('jobs').countDocuments({ workspaceId: ws, phase: 'stopped', stopReason: 'credits' }) : 0;
  return {
    noCredits, creditPaused,
    total, withEmail, withPhone, adLive, trend, pending, failed, scrapedToday, contacted, queuedJobs, collecting, active, activeName,
    serverCollector: srvCollect,
    worker: admin ? await workerInfo(ws) : myPc ? { version: myPc.version, seenAgo: Math.round((Date.now() - new Date(myPc.lastSeen).getTime()) / 1000), mine: true } : null,
    account: acct,
    queueWait: !srvCollect && waiting ? { why: waiting.waitWhy, until: waiting.waitUntil } : null,
    extensionUpdate: updateNeeded ? { min: MIN_COLLECT_VERSION, running: [...new Set(latestPcs.map((p) => p.version))].join(', ') } : null,
    extensionOld: myOld.length ? { running: [...new Set(myOld.map((p) => p.version))].join(', '), latest: workerState.latest } : null,
    inboxUnread: await unreadCount(req.user), // the bell's red number
    // the team: the shared daily page limit for the whole server; a customer: their own pages today
    workerVisitsToday: admin ? visits : myToday,
    running: settings.running, pausedReason: settings.pausedReason, dailyLimit: admin ? settings.dailyLimit : null,
    cooldownUntil: activeCooldown(settings),
    lastSyncAt: (await getWsSettings(ws)).lastSyncAt || null,
  };
}

/** Stop: cancel this workspace's work that hasn't happened yet. Everything already found stays. */
r.post('/runner/stop', ah(async (req) => {
  const now = new Date();
  const jobs = await col('jobs').updateMany({ workspaceId: req.ws, phase: { $in: ['queued', 'collecting'] } }, { $set: { phase: 'stopped', stoppedAt: now } });
  const pages = await stopPages(req.ws);
  await activity('stopped', `Stopped — ${jobs.modifiedCount} searches and ${pages} pages cancelled. Everything found so far is kept.`, { workspaceId: req.ws });
  return { searches: jobs.modifiedCount, pages };
}));

// ---------------- getting started (onboarding.js): the welcome tour and the checklist ----------------
r.get('/onboarding', ah(async (req) => myOnboarding(req.user)));
r.post('/onboarding', ah(async (req) => recordOnboarding(req.user, { action: String(req.body?.action || ''), step: req.body?.step })));

r.get('/meta', ah(async (req) => ({
  keywords: (await col('leads').distinct('keywords', { workspaceId: req.ws })).filter(Boolean).sort(),
  countries: (await col('leads').distinct('country', { workspaceId: req.ws })).filter(Boolean).sort(),
  statuses: STATUSES,
})));

// ---------------- leads ----------------
r.get('/leads', ah(async (req) => {
  const per = Math.min(200, Math.max(1, Number(req.query.per) || 50));
  const page = Math.max(1, Number(req.query.page) || 1);
  const [items, total, locked] = await Promise.all([
    leadsCursor(req.ws, req.query, { skip: (page - 1) * per, limit: per }).toArray(),
    countLeads(buildFilter(req.ws, req.query), req.query),
    lockedCount(req.ws, buildFilter(req.ws, req.query)),
  ]);
  // leads not paid for yet: shown locked (no name, link or contact) until credits unlock them
  return { items: await viewLeads(req.ws, items), total, locked, page, per };
}));

// the numbers on the filter chips: with every other filter applied, how many have a phone, an email…
r.get('/leads/counts', ah(async (req) => {
  const { need, has, ...rest } = req.query;
  const base = buildFilter(req.ws, rest);
  const counts = await Promise.all(Object.values(CONTACT_KINDS).map((c) => countLeads({ $and: [...base.$and, c] }, rest)));
  return Object.fromEntries(Object.keys(CONTACT_KINDS).map((k, i) => [k, counts[i]]));
}));

// Ad insights of the leads in view (the same filters as the list; none = every lead): hooks, offers, prices,
// formats, how they take orders, top advertisers, categories — read from their ads, no AI (insights.js)
r.get('/leads/insights', ah(async (req) => {
  await requireInsights(req.ws);
  return insightsView(await leadsInsights(req.ws, buildFilter(req.ws, req.query), { fresh: req.query.fresh === '1' }));
}));
// more of a long list (every hook / every advertiser), page by page — the lead filters as on the page, plus
// kind=hooks|advertisers, page, per, find (search the list), minDays, sort
r.get('/leads/insights/list', ah(async (req) => {
  await requireInsights(req.ws);
  const { kind, page, per, find, minDays, sort, ...filters } = req.query;
  return insightsList(await leadsInsights(req.ws, buildFilter(req.ws, filters)), String(kind), { page, per, q: find, minDays, sort });
}));
r.get('/leads/insights.xlsx', ah(async (req, res) => {
  await requireInsights(req.ws);
  await requirePerk(req.ws, 'excelExport');
  const d = await leadsInsights(req.ws, buildFilter(req.ws, req.query));
  const shown = Object.entries(req.query).filter(([k, v]) => v && !['sort', 'dir', 'page', 'per', 'fresh'].includes(k)).map(([k, v]) => `${k}: ${v}`).join(', ');
  await sendInsightsWorkbook(res, d, [['Leads', `${d.leads} (${d.leadsWithAds} with ads)`], ['Filters', shown || 'All leads']], `All leads - ad insights - ${stamp()}.xlsx`);
}));

r.get('/leads/:id', ah(async (req, res) => {
  const lead = await col('leads').findOne({ workspaceId: req.ws, pageId: String(req.params.id) });
  if (!lead) return res.status(404).json({ error: 'Lead not found' });
  const [view] = await viewLeads(req.ws, [lead]);
  if (view !== lead) return { lead: view, ads: [], locked: true };
  const ads = await col('ads').find({ pageId: lead.pageId }).sort({ startDate: -1 }).limit(200).toArray();
  // ads are shared: show only this workspace's own keywords, never what other users searched for
  const mine = new Set(lead.keywords || []);
  const own = (a) => {
    const { keywords = [], keyword, projectIds, ...rest } = a;
    return { ...rest, keyword: [keyword, ...keywords].find((k) => mine.has(k)) || '' };
  };
  return { lead, ads: ads.map(own) };
}));

/** A link typed by a user must be a web link (no javascript: and the like). */
function webLink(v) {
  const s = String(v ?? '').trim().slice(0, 500);
  if (!s) return '';
  const withProto = /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;
  try {
    const u = new URL(withProto);
    if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
  } catch {
    /* fall through */
  }
  throw httpError(400, `"${s}" is not a valid web link`);
}

function contactFields(b) {
  const out = {};
  for (const k of ['pageName', 'category', 'notes']) if (k in b) out[k] = String(b[k] ?? '').trim().slice(0, k === 'notes' ? 5000 : 200);
  for (const k of ['pageUrl', 'website', 'instagram']) if (k in b) out[k] = webLink(b[k]);
  if ('status' in b) out.status = STATUSES.includes(b.status) ? b.status : 'New';
  const list = (v) => (Array.isArray(v) ? v : String(v ?? '').split(/[,\n]/)).slice(0, 50);
  if ('phones' in b) out.phones = uniqPhones(list(b.phones));
  if ('whatsapp' in b) out.whatsapp = uniqPhones(list(b.whatsapp));
  if ('emails' in b) out.emails = cleanEmails(list(b.emails));
  if ('website' in out) out.websites = out.website ? [out.website] : [];
  return out;
}

r.post('/leads', ah(async (req) => {
  const f = contactFields(req.body || {});
  const now = new Date();
  const ws = req.ws;
  const pageId = `manual-${crypto.randomBytes(8).toString('hex')}`;
  const hasContact = (f.phones || []).length || (f.emails || []).length || (f.whatsapp || []).length;
  const { status = 'New', notes = '', ...contact } = f;
  // the shared page: only read later if a Facebook link was given and no contact yet
  await col('pages').insertOne({
    pageId, phones: [], emails: [], whatsapp: [], websites: [], website: '', instagram: '', adCount: 0, retries: 0, contactSource: 'manual',
    ...contact, ...(contact.pageUrl ? { urlKey: urlKeyOf(contact.pageUrl) } : {}), scrapeStatus: f.pageUrl && !hasContact ? 'pending' : 'done', wantedBy: [ws], createdAt: now, updatedAt: now,
  });
  const lead = {
    workspaceId: ws, pageId, status, notes, keywords: ['manual'], jobIds: [], projectIds: [], overrides: Object.keys(contact).filter((k) => OVERRIDABLE.includes(k)),
    syncedAt: null, createdAt: now, updatedAt: now, changedAt: now,
  };
  await col('leads').insertOne(lead);
  await syncLeads([pageId]);
  return col('leads').findOne({ workspaceId: ws, pageId });
}));

r.patch('/leads/:id', ah(async (req, res) => {
  const set = { ...contactFields(req.body || {}), updatedAt: new Date(), changedAt: new Date() };
  const edited = Object.keys(set).filter((k) => OVERRIDABLE.includes(k));
  const out = await col('leads').findOneAndUpdate(
    { workspaceId: req.ws, pageId: String(req.params.id) },
    { $set: set, ...(edited.length ? { $addToSet: { overrides: { $each: edited } } } : {}) },
    { returnDocument: 'after' },
  );
  if (!out) return res.status(404).json({ error: 'Lead not found' });
  await refreshSx({ _id: out._id }); // its search text (the search box)
  return out;
}));

r.post('/leads/bulk', ah(async (req) => {
  const { ids, action, value } = req.body || {};
  if (!Array.isArray(ids) || !ids.length) throw httpError(400, 'Select at least one lead');
  const pageIds = ids.slice(0, 5000).map(String);
  const filter = { workspaceId: req.ws, pageId: { $in: pageIds } };
  const now = new Date();
  if (action === 'status') {
    const out = await col('leads').updateMany(filter, { $set: { status: STATUSES.includes(value) ? value : 'New', updatedAt: now, changedAt: now } });
    return { updated: out.modifiedCount };
  }
  if (action === 'rescrape') {
    const mine = await col('leads').distinct('pageId', filter);
    return { queued: await queuePages(req.ws, mine, { force: true }) };
  }
  if (action === 'delete') {
    const out = await deleteLeads(req.ws, pageIds);
    await activity('delete', `${out.leads} leads deleted`, { workspaceId: req.ws });
    return out;
  }
  throw httpError(400, 'Unknown bulk action');
}));

// ---------------- searches (jobs) ----------------
/** Per search: Pages read, waiting, with a contact — one aggregation for all of them. Map jobId → numbers. */
async function jobCounts(ws, ids) {
  const counts = new Map();
  if (!ids.length) return counts;
  const has = (f) => ({ $gt: [{ $size: { $ifNull: [`$${f}`, []] } }, 0] });
  const rows = await col('leads')
    .aggregate([
      { $match: { workspaceId: ws, jobIds: { $in: ids } } },
      { $project: { jobIds: 1, s: '$scrapeStatus', p: { $eq: ['$charged', true] }, na: { $or: [{ $eq: ['$scrapeStatus', 'failed'] }, { $eq: ['$lastError', 'Page not available'] }] }, ph: has('phones'), em: has('emails'), wa: has('whatsapp'), c: { $or: [has('emails'), has('phones'), has('whatsapp')] } } },
      { $unwind: '$jobIds' },
      { $match: { jobIds: { $in: ids } } },
      {
        $group: {
          _id: '$jobIds',
          scraped: { $sum: { $cond: [{ $in: ['$s', ['done', 'failed']] }, 1, 0] } },
          pending: { $sum: { $cond: [{ $in: ['$s', ['pending', 'working']] }, 1, 0] } },
          stopped: { $sum: { $cond: [{ $eq: ['$s', 'stopped'] }, 1, 0] } },
          withContact: { $sum: { $cond: ['$c', 1, 0] } },
          phones: { $sum: { $cond: ['$ph', 1, 0] } },
          emails: { $sum: { $cond: ['$em', 1, 0] } },
          whatsapp: { $sum: { $cond: ['$wa', 1, 0] } },
          // the paid part (a limited account sees only these in full) and what is still locked
          paid: { $sum: { $cond: ['$p', 1, 0] } },
          paidContact: { $sum: { $cond: [{ $and: ['$p', '$c'] }, 1, 0] } },
          paidPhones: { $sum: { $cond: [{ $and: ['$p', '$ph'] }, 1, 0] } },
          paidEmails: { $sum: { $cond: [{ $and: ['$p', '$em'] }, 1, 0] } },
          paidWhatsapp: { $sum: { $cond: [{ $and: ['$p', '$wa'] }, 1, 0] } },
          locked: { $sum: { $cond: [{ $and: [{ $not: ['$p'] }, { $not: ['$na'] }] }, 1, 0] } },
          unavailable: { $sum: { $cond: ['$na', 1, 0] } },
        },
      },
    ])
    .toArray();
  for (const x of rows) counts.set(x._id, x);
  return counts;
}

r.get('/jobs', ah(async (req) => {
  // the newest 200, plus every search still waiting or running and every one active in the last 6 hours — with
  // hundreds queued, the running ones (queued first, so older) must not drop off the board
  const since = new Date(Date.now() - 6 * 3600e3);
  const lists = await Promise.all([
    col('jobs').find({ workspaceId: req.ws }).sort({ createdAt: -1 }).limit(200).toArray(),
    col('jobs').find({ workspaceId: req.ws, phase: { $in: ['queued', 'collecting'] } }).limit(3000).toArray(),
    col('jobs').find({ workspaceId: req.ws, lastActivity: { $gte: since } }).sort({ lastActivity: -1 }).limit(1000).toArray(),
  ]);
  const byId = new Map();
  for (const j of lists.flat()) byId.set(String(j._id), j);
  const jobs = [...byId.values()].sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0));
  // one query for the numbers of every job (instead of three per job)
  // — counted at most every 15 s per account, and once for tabs asking at the same moment (memo.js): the Searches
  // and Paste links pages ask every few seconds, and for the team this reads tens of thousands of leads
  const ids = jobs.map((j) => String(j._id));
  const counts = await memo(`jobcounts:${req.ws}`, 15e3, () => jobCounts(req.ws, ids));
  // computer names: the team's view only (a customer never sees them) — and only the computers of these searches
  const names = isAdmin(req) ? await pcNames([...new Set(jobs.map((j) => j.collector).filter((c) => c && c !== 'server'))]) : new Map();
  // a limited account sees the contacts of the leads it paid for, and how many are still locked (the search report)
  const { unlimited } = await accountOf(req.ws);
  return jobs.map((j) => {
    const c = counts.get(String(j._id)) || {};
    const seen = unlimited
      ? { withContact: c.withContact || 0, phones: c.phones || 0, emails: c.emails || 0, whatsapp: c.whatsapp || 0, unlocked: null, locked: 0 }
      : { withContact: c.paidContact || 0, phones: c.paidPhones || 0, emails: c.paidEmails || 0, whatsapp: c.paidWhatsapp || 0, unlocked: c.paid || 0, locked: c.locked || 0 };
    return {
      ...jobDTO(j), projectId: j.projectId ? String(j.projectId) : null, scraped: c.scraped || 0, pending: c.pending || 0, stoppedPages: c.stopped || 0,
      ...seen, unavailable: c.unavailable || 0,
      // which computer collected it: for the team only (a customer sees what was found, not where)
      pc: isAdmin(req) && j.collector ? (j.collector === 'server' ? 'Server (Background)' : names.get(j.collector) || null) : null,
      serverBackground: j.collector === 'server',
      ...(isAdmin(req) ? {} : { stuckNote: j.stuckNote ? 'stuck' : '', collector: undefined }),
    };
  });
}));

// ---------------- the computers running the extension (pcs.js) ----------------
// the team sees every computer; a customer only the ones connected to their account
const pcScope = (req) => (isAdmin(req) ? null : req.ws);
const ownPc = async (req) => {
  const pc = await getPc(String(req.params.id));
  if (!pc || (!isAdmin(req) && String(pc.workspaceId) !== String(req.ws))) throw httpError(404, 'Computer not found');
  return pc;
};
r.get('/pcs', ah(async (req) => listPcs(pcScope(req))));
r.put('/pcs/:id', ah(async (req) => {
  await ownPc(req);
  await updatePc(req.params.id, req.body || {});
  return listPcs(pcScope(req));
}));
r.delete('/pcs/:id', ah(async (req) => {
  await ownPc(req);
  await col('pcs').deleteOne({ _id: String(req.params.id) });
  return listPcs(pcScope(req));
}));

// ---------------- the customer's own extension keys (auth.js: requireWorker) ----------------
r.get('/extension/keys', ah(async (req) =>
  (await col('extokens').find({ userId: req.user._id }).sort({ createdAt: -1 }).toArray()).map((t) => ({ id: t._id.slice(0, 16), label: t.label, hint: t.hint, createdAt: t.createdAt, lastUsed: t.lastUsed })),
));
r.post('/extension/keys', ah(async (req) => {
  const existing = await col('extokens').find({ userId: req.user._id }).sort({ lastUsed: -1, createdAt: -1 }).project({ _id: 1 }).toArray();
  if (existing.length >= 10) {
    await col('extokens').deleteMany({ _id: { $in: existing.slice(9).map((t) => t._id) } });
  }
  return { key: await createExtensionKey(req.user, req.body?.label || String(req.get('user-agent') || '').match(/(Chrome|Edg|Firefox)\/[\d]+/)?.[0] || 'Chrome') };
}));
r.delete('/extension/keys/:id', ah(async (req) => {
  const id = String(req.params.id);
  if (!/^[0-9a-f]{16}$/.test(id)) throw httpError(400, 'Bad key');
  await col('extokens').deleteOne({ userId: req.user._id, _id: { $regex: `^${id}` } });
  return { ok: true };
}));

// keywords started in one go (one batch); each becomes its own search
export const MAX_KEYWORDS = 500;

r.post('/jobs', ah(async (req) => startSearches(req, req.body || {})));

/** Starts searches (one per keyword) — the Searches page, and AI Connect (req = { ws, user }). */
export async function startSearches(req, b) {
  const s = await getSettings();
  const asked = uniq(Array.isArray(b.keywords) ? b.keywords : String(b.keywords || '').split(/[,\n]/)).map((k) => k.slice(0, 200)).slice(0, MAX_KEYWORDS);
  if (!asked.length) throw httpError(400, 'Enter at least one keyword');
  const country = String(b.country || 'BD').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5) || 'BD';
  // a keyword that is already waiting or collecting (same country) is not added again — pressing Start twice
  // used to collect the same ads twice and push every other search back
  const running = await col('jobs')
    .find({ workspaceId: req.ws, country, phase: { $in: ['queued', 'collecting'] } })
    .project({ keyword: 1 })
    .toArray();
  const busy = new Set(running.map((j) => j.keyword.trim().toLowerCase()));
  const keywords = asked.filter((k) => !busy.has(k.trim().toLowerCase()));
  const skipped = asked.filter((k) => busy.has(k.trim().toLowerCase()));
  if (!keywords.length) return { created: 0, skipped };
  await checkSearchQuota(req, keywords.length);
  // the plan's ceiling — and "only pages with N+ ads" only on a plan that has it
  const acc = await accountOf(req.ws);
  const maxAds = Math.min(clampMaxAds(b.maxAds, acc.unlimited ? s.maxAds : acc.maxAdsPerSearch), acc.maxAdsPerSearch);
  const minAds = acc.minAdsFilter ? Math.max(1, Math.round(Number(b.minAds) || 1)) : 1;
  const filters = cleanAdFilters(b.filters); // the Ad Library's own filters and sort — built into its link
  const now = Date.now();
  // the keywords started together are one batch — they can be started again together (Searches → batches)
  const batchId = crypto.randomBytes(8).toString('hex');
  const docs = [];
  for (const [i, keyword] of keywords.entries()) {
    docs.push({
      workspaceId: req.ws, userId: req.user._id, keyword, country, maxAds, minAds, filters, url: adLibraryUrl(keyword, country, filters), phase: 'queued', manual: false,
      adsSeen: 0, pageIds: [], projectId: await ensureProject(req.ws, keyword, country), createdAt: new Date(now + i), batchId, batchAt: new Date(now),
    });
  }
  await col('jobs').insertMany(docs);
  for (const d of docs) await activity('queued', `Search queued: "${d.keyword}" (${country})`, { workspaceId: req.ws, projectId: d.projectId });
  kickAdlibCollector().catch(() => {});
  return { created: docs.length, skipped };
}

// ---------------- paste links (linkImport.js): Facebook Page links → a project of their own ----------------
r.post('/links/preview', ah(async (req) => previewLinks(req.ws, String(req.body?.text || '').slice(0, 300000))));
r.post('/links/import', ah(async (req) => {
  const text = String(req.body?.text || '').slice(0, 300000);
  checkLinks(text); // a wrong paste must not use up a search of the day
  await checkSearchQuota(req, 1); // one paste = one search (credits left, the plan's searches per day)
  return importLinks({ ws: req.ws, userId: req.user._id, text, name: req.body?.name });
}));

// ---------------- uploaded link files (linkDrip.js): added in batches — team accounts and the admin ----------------
const canUpload = async (req) => isAdmin(req) || isTeamWorkspace(req.ws);
async function requireUpload(req) {
  if (!(await canUpload(req))) throw httpError(403, 'Uploading a file of links is for team accounts');
}
const fileText = (req) => String(req.body?.text || '').slice(0, 20 * 1024 * 1024);
const fileKind = (req) => (req.body?.kind === 'csv' ? 'csv' : 'txt');
r.get('/links/drips', ah(async (req) => ({ allowed: await canUpload(req), drips: await listDrips(req.ws) })));
r.post('/links/drip/preview', ah(async (req) => {
  await requireUpload(req);
  return previewFile(fileText(req), fileKind(req));
}));
r.post('/links/drip', ah(async (req) => {
  await requireUpload(req);
  const b = req.body || {};
  return createDrip({ ws: req.ws, userId: req.user._id, text: fileText(req), kind: fileKind(req), name: b.name, pacing: b });
}));
r.post('/links/drips/:id/:action', ah(async (req) => {
  await requireUpload(req);
  return controlDrip(req.ws, oid(req.params.id), String(req.params.action));
}));

r.delete('/jobs/:id', ah(async (req) => {
  await col('jobs').deleteOne({ _id: oid(req.params.id), workspaceId: req.ws, phase: { $ne: 'collecting' } });
  return { ok: true };
}));

// stop one search: waiting → never starts; collecting → the extension sees "stopped" within a few scrolls.
// Ads and pages already found stay (and their pages are still read).
r.post('/jobs/:id/stop', ah(async (req) => {
  const r2 = await col('jobs').findOneAndUpdate(
    { _id: oid(req.params.id), workspaceId: req.ws, phase: { $in: ['queued', 'collecting'] } },
    { $set: { phase: 'stopped', stoppedAt: new Date() } },
  );
  if (!r2) throw httpError(409, 'This search is not waiting or collecting any more');
  await activity('stopped', `Stopped the search "${r2.keyword}"`, { workspaceId: req.ws, projectId: r2.projectId });
  return { ok: true };
}));

r.post('/jobs/:id/requeue', ah(async (req) => {
  const j = await col('jobs').findOne({ _id: oid(req.params.id), workspaceId: req.ws });
  if (!j) throw httpError(404, 'Search not found');
  if (['queued', 'collecting'].includes(j.phase)) throw httpError(409, 'This search is already running');
  if (j.kind === 'links') throw httpError(400, 'This was made from pasted links — use Re-scrape on its leads, or paste the links again');
  await checkSearchQuota(req, 1);
  await col('jobs').updateOne(
    { _id: j._id },
    {
      $set: { phase: 'queued', createdAt: new Date(), adsSeen: 0, versionsSeen: 0 },
      // searched again from the start → its time starts again too
      $unset: { startedAt: '', collectedAt: '', stoppedAt: '', note: '', notifiedAt: '', collectCursor: '', totalResults: '', pagesFetched: '', endReason: '', repeatPages: '' },
    },
  );
  kickAdlibCollector().catch(() => {});
  return { ok: true };
}));

/**
 * Continue the pages of one search (a keyword search or a paste of links) that Stop cancelled: they go back into the
 * page queue for this account, like a project's "Restart stopped pages". Pages already read are not read again.
 */
r.post('/jobs/:id/continue', ah(async (req) => {
  const j = await col('jobs').findOne({ _id: oid(req.params.id), workspaceId: req.ws }, { projection: { keyword: 1, projectId: 1 } });
  if (!j) throw httpError(404, 'Search not found');
  const pageIds = await col('leads').distinct('pageId', { workspaceId: req.ws, jobIds: String(j._id), scrapeStatus: 'stopped' });
  if (!pageIds.length) throw httpError(409, 'No stopped pages to continue in this search');
  const n = await queuePages(req.ws, pageIds);
  await activity('resumed', `"${j.keyword}" — ${n} stopped pages queued again`, { workspaceId: req.ws, projectId: j.projectId });
  return { pages: n };
}));

// ---------------- batches: the keywords that were started together ----------------
// Each "Start searches" press is one batch (batchId). Searches from before batches existed are grouped by
// the moment they were added (one press = createdAt a few ms apart, same person).
const BATCH_DAYS = 30;
const LEGACY_GAP_MS = 2000;

async function listBatches(ws) {
  const since = new Date(Date.now() - BATCH_DAYS * 86400e3);
  const jobs = await col('jobs')
    .find({ workspaceId: ws, kind: { $ne: 'links' }, $or: [{ batchAt: { $gte: since } }, { batchAt: { $exists: false }, createdAt: { $gte: since } }] })
    .project({ keyword: 1, phase: 1, createdAt: 1, batchId: 1, batchAt: 1, userId: 1, projectId: 1 })
    .sort({ createdAt: 1 })
    .toArray();
  const groups = new Map();
  let legacy = null; // the open group of old searches
  for (const j of jobs) {
    let key;
    if (j.batchId) key = j.batchId;
    else {
      const t = new Date(j.createdAt).getTime();
      if (!legacy || t - legacy.last > LEGACY_GAP_MS || String(legacy.user) !== String(j.userId)) legacy = { key: `old-${j._id}`, user: j.userId };
      legacy.last = t;
      key = legacy.key;
    }
    if (!groups.has(key)) groups.set(key, { id: key, at: j.batchAt || j.createdAt, jobs: [] });
    groups.get(key).jobs.push(j);
  }
  return [...groups.values()]
    .filter((g) => g.jobs.length > 1) // one keyword on its own has its own "Search again"
    .map((g) => {
      const n = (p) => g.jobs.filter((j) => j.phase === p).length;
      return {
        id: g.id,
        at: g.jobs.reduce((m, j) => (new Date(j.createdAt) < new Date(m) ? j.createdAt : m), g.at),
        total: g.jobs.length,
        waiting: n('queued'),
        collecting: n('collecting'),
        stopped: n('stopped'),
        done: g.jobs.length - n('queued') - n('collecting') - n('stopped'),
        keywords: g.jobs.map((j) => j.keyword),
        // each keyword with where it is, for the chips (done / running / waiting / stopped) — a click opens its project
        items: g.jobs.map((j) => ({ id: String(j._id), keyword: j.keyword, phase: j.phase, projectId: j.projectId ? String(j.projectId) : null })),
        ids: g.jobs.map((j) => String(j._id)),
      };
    })
    .sort((a, b) => new Date(b.at) - new Date(a.at))
    .slice(0, 30);
}
r.get('/jobs/batches', ah(async (req) => listBatches(req.ws)));

/**
 * Start the stopped searches of one batch again, together. A search the server was collecting goes on
 * where it stopped (its place in the Ad Library results is kept); the others start from the top, like
 * "Search again". Their pages that Stop cancelled are queued again too. A keyword that is already waiting
 * or collecting is skipped. The whole batch keeps belonging together (old searches get a batchId here).
 */
r.post('/jobs/batches/restart', ah(async (req) => {
  const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).slice(0, 500).map(String).filter((x) => /^[0-9a-f]{24}$/.test(x)).map((x) => oid(x));
  if (!ids.length) throw httpError(400, 'No searches given');
  const all = await col('jobs').find({ _id: { $in: ids }, workspaceId: req.ws, kind: { $ne: 'links' } }).sort({ createdAt: 1 }).toArray();
  const stopped = all.filter((j) => j.phase === 'stopped');
  const busy = new Set(
    (await col('jobs').find({ workspaceId: req.ws, phase: { $in: ['queued', 'collecting'] } }).project({ keyword: 1, country: 1 }).toArray()).map((j) => `${j.country}|${j.keyword.trim().toLowerCase()}`),
  );
  const todo = [];
  for (const j of stopped) {
    const key = `${j.country}|${j.keyword.trim().toLowerCase()}`;
    if (busy.has(key)) continue; // already running, or the same keyword twice
    busy.add(key);
    todo.push(j);
  }
  const projectIds = [...new Set(todo.map((j) => j.projectId).filter(Boolean).map(String))].map((id) => oid(id));
  const pageIds = projectIds.length ? await col('leads').distinct('pageId', { workspaceId: req.ws, projectIds: { $in: projectIds }, scrapeStatus: 'stopped' }) : [];
  if (!todo.length && !pageIds.length) return { searches: 0, pages: 0, skipped: stopped.length - todo.length };
  if (todo.length) await checkSearchQuota(req, todo.length);

  // old searches: tie the whole group together first, so it stays one batch after the restart
  const untagged = all.filter((j) => !j.batchId);
  if (untagged.length) {
    const batchAt = all.reduce((m, j) => (new Date(j.createdAt) < m ? new Date(j.createdAt) : m), new Date());
    await col('jobs').updateMany({ _id: { $in: untagged.map((j) => j._id) } }, { $set: { batchId: crypto.randomBytes(8).toString('hex'), batchAt } });
  }
  const now = Date.now();
  for (const [i, j] of todo.entries()) {
    // the server collector can continue from its saved place; anything else starts from the first result
    const resume = j.collector === 'server' && j.collectCursor && j.adsSeen > 0 && (j.minAds || 1) <= 1;
    await col('jobs').updateOne(
      { _id: j._id, phase: 'stopped' },
      resume
        ? { $set: { phase: 'queued', createdAt: new Date(now + i) }, $unset: { collectedAt: '', stoppedAt: '', note: '', notifiedAt: '', endReason: '' } }
        : {
            $set: { phase: 'queued', createdAt: new Date(now + i), adsSeen: 0, versionsSeen: 0 },
            $unset: { startedAt: '', collectedAt: '', stoppedAt: '', note: '', notifiedAt: '', collectCursor: '', totalResults: '', pagesFetched: '', endReason: '', repeatPages: '' },
          },
    );
  }
  const pages = await queuePages(req.ws, pageIds);
  await activity('resumed', `Started again: ${todo.length} stopped searches of a batch${pages ? ` and ${pages} stopped pages` : ''}`, { workspaceId: req.ws });
  kickAdlibCollector().catch(() => {});
  return { searches: todo.length, pages, skipped: stopped.length - todo.length };
}));

// ---------------- settings ----------------
const workerPublic = (s) => ({ running: s.running, pausedReason: s.pausedReason, dailyLimit: s.dailyLimit, maxAds: s.maxAds, cooldownUntil: activeCooldown(s), proxyEnabled: Boolean(s.proxyEnabled) });

const settingsDTO = async (req, s) => ({
  workspace: await getWsSettings(req.ws),
  worker: isAdmin(req) ? s : workerPublic(s),
  isAdmin: isAdmin(req),
  ...(isAdmin(req) ? { proxyStatus: await proxyStatus(s), proxyGroups: await proxyGroups(s) } : {}),
});

r.get('/settings', ah(async (req) => settingsDTO(req, await getSettings())));

// ---------------- the bell: the in-app notification box (inbox.js) ----------------
r.get('/inbox', ah(async (req) => {
  const user = await col('users').findOne({ _id: req.user._id });
  return { items: await listInbox(user), unread: await unreadCount(user) };
}));
r.post('/inbox/read', ah(async (req) => {
  await markRead(req.user);
  return { ok: true };
}));

// ---------------- notifications: "your search is ready" by email + push (notify.js) ----------------
const notifyDTO = async (req) => {
  const s = await getSmtp();
  const u = await col('users').findOne({ _id: req.user._id });
  return {
    prefs: prefsOf(u),
    loginEmail: u.email,
    emailReady: smtpReady(s),
    vapidPublicKey: (await vapidKeys()).publicKey,
    devices: await col('pushsubs').countDocuments({ userId: req.user._id }),
    isAdmin: isAdmin(req),
    ...(isAdmin(req) ? { smtp: smtpPublic(s) } : {}),
  };
};
r.get('/notify', ah(async (req) => notifyDTO(req)));
r.put('/notify/prefs', ah(async (req) => {
  const b = req.body || {};
  const to = parseRecipients(b.to);
  await col('users').updateOne({ _id: req.user._id }, { $set: { notify: { email: b.email !== false, push: b.push !== false, to } } });
  return notifyDTO(req);
}));
r.put('/notify/smtp', ah(async (req) => {
  if (!isAdmin(req)) throw httpError(403, 'Only an admin can set up email');
  await saveSmtp(req.body || {});
  return notifyDTO(req);
}));
// a browser that allowed notifications: remember where to push
r.post('/notify/subscribe', ah(async (req) => {
  await requirePerk(req.ws, 'notifications');
  const sub = req.body?.subscription || {};
  const endpoint = String(sub.endpoint || '');
  if (!/^https:\/\//.test(endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) throw httpError(400, 'Not a push subscription');
  await col('pushsubs').updateOne(
    { endpoint },
    { $set: { endpoint, keys: { p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth) }, userId: req.user._id, workspaceId: req.ws, ua: String(req.get('user-agent') || '').slice(0, 200), at: new Date() } },
    { upsert: true },
  );
  return notifyDTO(req);
}));
r.post('/notify/unsubscribe', ah(async (req) => {
  await col('pushsubs').deleteOne({ endpoint: String(req.body?.endpoint || ''), userId: req.user._id });
  return notifyDTO(req);
}));
r.post('/notify/test', ah(async (req) => {
  await requirePerk(req.ws, 'notifications');
  return sendTest(await col('users').findOne({ _id: req.user._id }));
}));

r.put('/settings', ah(async (req) => {
  const b = req.body || {};
  if (b.worker && Object.keys(b.worker).length) {
    if (!isAdmin(req)) throw httpError(403, 'Only an admin can change the worker settings');
    const before = await getSettings();
    const s = await updateSettings(b.worker);
    // a new proxy list: forget the IPs that are in neither list any more (their counts would only confuse) —
    // a group that is only switched off keeps its counts
    const all = allProxies(s);
    if (('proxyList' in b.worker || 'resiList' in b.worker) && all.length) await forgetOldProxies(all);
    if ('running' in b.worker && before.running !== s.running) await activity(s.running ? 'resumed' : 'paused', s.running ? 'Resumed' : 'Paused');
  }
  if (b.workspace) await updateWsSettings(req.ws, b.workspace);
  return settingsDTO(req, await getSettings());
}));

// ---------------- pipeline (dashboard: what happened, what's happening now) ----------------
r.get('/pipeline', ah(async (req) => {
  const ws = req.ws;
  const s = await getSettings();
  const [collecting, working, queuedJobs, activityList, doneToday, pendingAll] = await Promise.all([
    col('jobs').findOne({ workspaceId: ws, phase: 'collecting' }, { sort: { startedAt: -1 } }),
    col('leads').findOne({ workspaceId: ws, scrapeStatus: 'working' }, { projection: { pageName: 1, pageId: 1, projectIds: 1 } }),
    col('jobs').find({ workspaceId: ws, phase: 'queued' }).sort({ createdAt: 1 }).project({ keyword: 1, country: 1 }).toArray(),
    // engine-wide lines (proxy, breaks …) are for the team only
    col('activity').find({ workspaceId: isAdmin(req) ? { $in: [ws, null] } : ws }).sort({ ts: -1 }).limit(40).toArray(),
    visitsToday(),
    col('leads').countDocuments({ workspaceId: ws, scrapeStatus: { $in: ['pending', 'working'] } }),
  ]);
  const focusId =
    collecting?.projectId ||
    working?.projectIds?.[0] ||
    (await col('jobs').findOne({ workspaceId: ws, projectId: { $exists: true } }, { sort: { createdAt: -1 } }))?.projectId;
  let focus = null;
  const p = focusId ? await col('projects').findOne({ _id: focusId, workspaceId: ws }) : null;
  if (p) {
    // the project's numbers are counted ahead (projectStats.js)
    const [st, lastJob] = await Promise.all([projectStats(p), col('jobs').findOne({ projectId: p._id }, { sort: { createdAt: -1 } })]);
    const { leads, pending, failed, withContact: contact, ads } = st;
    const vis = computeJobVisibility(lastJob || {});
    focus = {
      id: String(p._id), name: p.name, country: p.country, leads, pending, failed, withContact: contact, ads,
      jobPhase: lastJob?.phase || 'collected', jobAds: lastJob?.adsSeen || 0, maxAds: lastJob?.maxAds || s.maxAds,
      totalResults: vis.totalResults, targetAds: vis.targetAds, remainingAds: vis.remainingAds,
      serverBackground: lastJob?.collector === 'server',
      queuedAt: lastJob?.createdAt, startedAt: lastJob?.startedAt, collectedAt: lastJob?.collectedAt,
    };
  }
  // seconds per page: delay + ~5s to open the page, divided over the parallel tabs
  const perPage = ((s.delayMin + s.delayMax) / 2 + 5) / Math.max(1, s.parallel);
  const left = Math.max(0, Math.min(pendingAll, s.dailyLimit - doneToday));
  const lastDone = await col('pages').find({ scrapedAt: { $gte: new Date(Date.now() - 60 * 60e3) } }).sort({ scrapedAt: -1 }).limit(16).project({ scrapedAt: 1 }).toArray();
  const gaps = [];
  for (let i = 1; i < lastDone.length; i++) {
    const g = (lastDone[i - 1].scrapedAt - lastDone[i].scrapedAt) / 1000;
    if (g > 0 && g < 300) gaps.push(g);
  }
  const measured = gaps.length >= 3 ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null;
  const secPerPage = measured || perPage;
  // who reads the pages: the server through the proxy list, or Chrome
  const pool = proxyPool(s);
  const ipStates = await col('proxystate').find({ _id: { $in: pool.map((p) => p.id) } }).toArray();
  const ipRest = ipStates.filter((x) => x.wallUntil && new Date(x.wallUntil) > new Date());
  // bad IPs rest 12 h at a time — counted apart from the short, normal rests (see the dashboard's IP bar)
  const ipBad = ipStates.filter(isBadIp).length;
  const ipRestingGood = ipRest.filter((x) => !isBadIp(x)).length;
  // the engine may be another process (roles.js): its live state comes from there
  const eng = await engineLive();
  const server = serverReads(s, pool)
    ? {
        lanes: eng.readerLanes,
        ips: pool.length,
        resting: ipRest.length,
        bad: ipBad,
        restingGood: ipRestingGood,
        nextIpAt: ipRest.length ? new Date(Math.min(...ipRest.map((x) => new Date(x.wallUntil).getTime()))) : null,
        forChrome: await col('pages').countDocuments({ scrapeStatus: 'pending', needsBrowser: true }),
        chromeWaitUntil: s.browserCooldownUntil && new Date(s.browserCooldownUntil) > new Date() ? s.browserCooldownUntil : null,
      }
    : null;
  // the live board: who reads what right now, the last pages read (this workspace), and the pace
  const [recentLeads, last5] = await Promise.all([
    col('leads')
      .find({ workspaceId: ws, scrapedAt: { $gte: new Date(Date.now() - 30 * 60e3) } })
      .sort({ scrapedAt: -1 })
      .limit(10)
      .project({ pageName: 1, pageId: 1, phones: 1, emails: 1, whatsapp: 1, scrapeStatus: 1, lastError: 1, scrapedAt: 1, category: 1 })
      .toArray(),
    col('leads').countDocuments({ workspaceId: ws, scrapedAt: { $gte: new Date(Date.now() - 5 * 60e3) } }),
  ]);
  const live = {
    lanes: server ? eng.readerNow : working ? [{ lane: 1, page: working.pageName || working.pageId, ip: 'Chrome', sec: null }] : [],
    perMin: Math.round((last5 / 5) * 10) / 10,
    recent: recentLeads.map((l) => ({
      id: l.pageId,
      name: l.pageName || l.pageId,
      category: l.category || '',
      phones: (l.phones || []).length,
      emails: (l.emails || []).length,
      whatsapp: (l.whatsapp || []).length,
      outcome: l.scrapeStatus === 'failed' ? 'failed' : l.lastError === 'Page not available' ? 'unavailable' : (l.phones || []).length || (l.emails || []).length || (l.whatsapp || []).length ? 'contact' : 'none',
      at: l.scrapedAt,
    })),
  };
  // a customer sees only their own work: no proxy IPs, no other customers' pages being read, no engine health —
  // instead what THEY can act on (credits, email, their extension)
  const admin = isAdmin(req);
  const account = await accountOf(ws);
  const srvHere = await serverCollectsFor(s, ws);
  const myPcs = admin ? [] : await col('pcs').find({ workspaceId: ws, lastSeen: { $gte: new Date(Date.now() - 2 * 60e3) } }).project({ _id: 1 }).toArray();
  const customerHealth = [];
  if (!admin) {
    if (!account.unlimited && account.credits <= -account.overdraft) {
      customerHealth.push({
        level: 'warn', key: 'no-credits', title: 'Out of credits — your searches are paused',
        detail: pendingAll ? `${pendingAll} pages are waiting. Buy credits and everything starts again by itself.` : 'Buy credits and your searches start again by themselves.',
        fix: 'Billing → buy credits or upgrade your plan',
      });
    } else if (!hasCredits(account)) {
      customerHealth.push({ level: 'warn', key: 'overdraft', title: account.credits < 0 ? `Your balance is ${account.credits} — running on credit` : 'You have no credits left', detail: `A search that is already running goes on down to -${account.overdraft}, then stops. New searches need credits. The minus is paid back from your next credits.`, fix: 'Billing → buy credits or upgrade your plan' });
    }
    else if (account.credits < 50 && !account.unlimited) customerHealth.push({ level: 'info', key: 'low-credits', title: `Only ${account.credits} credits left`, detail: '1 credit = 1 page read.', fix: 'Billing → buy credits' });
    if (req.user.emailVerified === false) customerHealth.push({ level: 'warn', key: 'verify', title: 'Confirm your email address', detail: 'We sent you a link. Searches start once your email is confirmed.', fix: 'Settings → Account → send the link again' });
    const myOldPcs = await col('pcs').find({ workspaceId: ws, lastSeen: { $gte: new Date(Date.now() - 5 * 60e3) } }).project({ version: 1 }).toArray();
    const oldVersions = [...new Set(myOldPcs.filter((p) => isOutdated(p.version)).map((p) => p.version))];
    if (oldVersions.length) customerHealth.push({ level: 'warn', key: 'extension-old', title: `Your Chrome extension is out of date (${oldVersions.join(', ')})`, detail: `The latest is ${workerState.latest}. It still works, but update it to get the latest fixes.`, fix: 'Chrome updates it by itself — or now: chrome://extensions → Developer mode → Update. On the old ZIP copy? Remove it and add the extension from the Chrome Web Store (Connect extension page).' });
    if ((queuedJobs.length || collecting) && !myPcs.length && !srvHere) customerHealth.push({ level: 'warn', key: 'no-extension', title: 'Your Chrome extension is not connected', detail: 'Your searches run in your own Chrome — they wait until the extension is installed and connected.', fix: 'Settings → Extension → connect' });
  }
  const collectVis = collecting ? computeJobVisibility(collecting) : null;
  return {
    server: admin ? server : null,
    serverCollector: srvHere,
    live: admin ? live : { ...live, lanes: [] },
    health: admin ? await engineHealth(s, ws) : customerHealth,
    account,
    extensionConnected: admin ? true : srvHere || myPcs.length > 0,
    running: s.running,
    pausedReason: s.pausedReason,
    cooldownUntil: activeCooldown(s),
    cooldownReason: activeCooldown(s) ? s.cooldownReason || '' : '',
    collecting: collecting
      ? {
          keyword: collecting.keyword, ads: collecting.adsSeen || 0, pages: (collecting.pageIds || []).length, maxAds: collecting.maxAds,
          totalResults: collectVis.totalResults, targetAds: collectVis.targetAds, remainingAds: collectVis.remainingAds,
          pagesFetched: collecting.pagesFetched || 1,
          serverBackground: collecting.collector === 'server',
          silentSec: Math.round((Date.now() - new Date(collecting.lastActivity || collecting.startedAt || Date.now()).getTime()) / 1000),
          pc: isAdmin(req) && collecting.collector ? (collecting.collector === 'server' ? 'Server (Background)' : pcName(await getPc(collecting.collector))) : null,
          tabHidden: !!collecting.tabHidden,
        }
      : null,
    working: working ? { name: working.pageName || working.pageId } : null,
    queued: queuedJobs.map((j) => ({ keyword: j.keyword, country: j.country })),
    focus,
    doneToday,
    dailyLimit: s.dailyLimit,
    pendingAll,
    etaMinutes: Math.max(left ? 1 : 0, Math.round((left * secPerPage) / 60)),
    secPerPage: Math.round(secPerPage),
    paceMeasured: !!measured,
    todayLeft: left,
    tomorrow: Math.max(0, pendingAll - left),
    worker: admin ? await workerInfo(ws) : null,
    activity: activityList.map(({ _id, projectId, workspaceId, ...a }) => a),
  };
}));

// ---------------- export (exportJobs.js) ----------------
// No row limit. The Leads page makes the file in the background (progress, then a plain download);
// the direct links below stream it in one request (kept for old pages and scripts).
r.post('/exports', ah(async (req) => {
  const kind = req.body?.kind === 'xlsx' ? 'xlsx' : 'csv';
  if (kind === 'xlsx') await requirePerk(req.ws, 'excelExport'); // CSV is for every plan, Excel for the paid ones
  markExport(req.ws);
  const q = req.body?.query && typeof req.body.query === 'object' ? req.body.query : {};
  const query = Object.fromEntries(Object.entries(q).filter(([, v]) => v != null && typeof v !== 'object').map(([k, v]) => [k, String(v).slice(0, 500)]));
  return startExportJob({ ws: req.ws, userId: req.user._id, kind, query });
}));
r.get('/exports/current', ah(async (req) => ({ export: await currentExport(req.ws) })));
r.get('/exports/:id', ah(async (req) => {
  const d = await exportStatus(req.ws, req.params.id);
  if (!d) throw httpError(404, 'Export not found');
  return d;
}));
r.get('/exports/:id/file', ah(async (req, res) => sendExport(req.ws, req.params.id, res)));

const stamp = () => new Date().toISOString().slice(0, 10);

r.get('/export.xlsx', ah(async (req, res) => {
  await requirePerk(req.ws, 'excelExport');
  markExport(req.ws);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="fb-leads-${stamp()}.xlsx"`);
  await writeLeadsXlsx(res, req.ws, req.query);
}));

r.get('/export.csv', ah(async (req, res) => {
  markExport(req.ws);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="fb-leads-${stamp()}.csv"`);
  await writeLeadsCsv(res, req.ws, req.query);
  res.end();
}));

// ---------------- google sheet ----------------
// Google Sheet sync — a perk of the bigger plans
r.post('/sheet/test', ah(async (req) => (await requirePerk(req.ws, 'sheetSync'), testSheet(req.ws))));
r.post('/sheet/sync', ah(async (req) => (await requirePerk(req.ws, 'sheetSync'), markExport(req.ws), syncSheet(req.ws, Boolean(req.body?.all)))));
r.post('/sheet/pull', ah(async (req) => (await requirePerk(req.ws, 'sheetSync'), pullSheet(req.ws))));

// used by the dev tools only: ingest from a JSON file of ads (admin)
r.post('/dev/ingest', ah(async (req) => {
  if (!isAdmin(req)) throw httpError(403, 'Only an admin can do this');
  const { keyword = 'test', country = 'BD', ads = [] } = req.body || {};
  const projectId = await ensureProject(req.ws, keyword, country);
  return ingestAds({ id: 'dev', workspaceId: req.ws, keyword, country, projectId }, ads);
}));

startExportSweep();

export default r;
