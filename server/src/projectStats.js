// Project numbers, counted ahead. Before: every page view counted every lead of every project (6 queries per
// project — 3,000 for 500 projects, reading each lead several times). Now one aggregation per account fills
// `projectstats` (one row per project) and pages read those rows.
//
// Stale-while-revalidate: rows older than the account's refresh interval are still shown at once, and a fresh
// count runs in the background — one at a time per account, across every web process (a lock in `statsmeta`).
// Each refresh counts from scratch, so a missed change can never stay wrong (nothing is added or subtracted).
// The interval adapts to the account: about 10× what the last count took (15 s – 2 min), which keeps the
// counting under ~10% of the database's time even for the biggest account, however many tabs are open.
// Something the person just did (a new search, an upload, a delete) marks the account "dirty": the next view
// counts again at once.
import { col, log } from './db.js';

export const MIN_TTL = 15e3;
export const MAX_TTL = 120e3;
const DUTY = 10; // refresh interval ≈ 10 × the time one refresh takes
const LOCK_MS = 5 * 60e3;
const FIRST_WAIT_MS = 20e3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const has = (f) => ({ $gt: [{ $size: { $ifNull: [`$${f}`, []] } }, 0] });
const CONTACT_EXPR = { $or: [has('emails'), has('phones'), has('whatsapp')] };
const CONTACT = { $or: [{ 'emails.0': { $exists: true } }, { 'phones.0': { $exists: true } }, { 'whatsapp.0': { $exists: true } }] };
const ZERO = { leads: 0, withContact: 0, withEmail: 0, noContact: 0, pending: 0, stopped: 0, failed: 0, done: 0, ads: 0, runs: 0, lastRunAt: null, adLive: 0, adRan: 0, adNone: 0 };

export const ttlOf = (meta) => Math.min(MAX_TTL, Math.max(MIN_TTL, (meta?.took || 0) * DUTY));
const isFresh = (meta) => !!meta?.at && Date.now() - new Date(meta.at).getTime() < ttlOf(meta) && !(meta.dirtyAt && new Date(meta.dirtyAt) > new Date(meta.at));

/** Counts every project of the account from scratch and stores the rows. */
export async function countAccount(ws) {
  const started = new Date();
  const [projects, before, leadRows, jobRows] = await Promise.all([
    col('projects').find({ workspaceId: ws }).project({ _id: 1, createdAt: 1 }).toArray(),
    col('projectstats').find({ workspaceId: ws }).project({ ads: 1, at: 1 }).toArray(),
    col('leads')
      .aggregate(
        [
          { $match: { workspaceId: ws } },
          { $project: { projectIds: 1, s: '$scrapeStatus', c: CONTACT_EXPR, e: has('emails'), a: '$adStatus' } },
          { $unwind: '$projectIds' },
          {
            $group: {
              _id: '$projectIds',
              leads: { $sum: 1 },
              withContact: { $sum: { $cond: ['$c', 1, 0] } },
              withEmail: { $sum: { $cond: ['$e', 1, 0] } },
              noContact: { $sum: { $cond: [{ $and: [{ $eq: ['$s', 'done'] }, { $not: ['$c'] }] }, 1, 0] } },
              pending: { $sum: { $cond: [{ $in: ['$s', ['pending', 'working']] }, 1, 0] } },
              stopped: { $sum: { $cond: [{ $eq: ['$s', 'stopped'] }, 1, 0] } },
              failed: { $sum: { $cond: [{ $eq: ['$s', 'failed'] }, 1, 0] } },
              done: { $sum: { $cond: [{ $eq: ['$s', 'done'] }, 1, 0] } },
              // is the page running ads (adCheck.js)
              adLive: { $sum: { $cond: [{ $eq: ['$a', 'live'] }, 1, 0] } },
              adRan: { $sum: { $cond: [{ $eq: ['$a', 'ran'] }, 1, 0] } },
              adNone: { $sum: { $cond: [{ $eq: ['$a', 'none'] }, 1, 0] } },
            },
          },
        ],
        { allowDiskUse: true },
      )
      .toArray(),
    col('jobs')
      .aggregate([
        { $match: { workspaceId: ws, projectId: { $ne: null } } },
        { $group: { _id: '$projectId', runs: { $sum: 1 }, lastRunAt: { $max: '$createdAt' }, lastActivity: { $max: { $ifNull: ['$lastActivity', '$createdAt'] } } } },
      ])
      .toArray(),
  ]);
  const leadsOf = new Map(leadRows.map((x) => [String(x._id), x]));
  const jobsOf = new Map(jobRows.map((x) => [String(x._id), x]));
  const prev = new Map(before.map((x) => [String(x._id), x]));
  // ads change only while a search of the project runs: recount those (and new rows); keep the others
  const adsOf = new Map();
  const recount = projects.filter((p) => {
    const old = prev.get(String(p._id));
    const j = jobsOf.get(String(p._id));
    return !old || typeof old.ads !== 'number' || (j?.lastActivity && new Date(j.lastActivity) >= new Date(old.at || 0) - 60e3);
  });
  for (let i = 0; i < recount.length; i += 8) {
    await Promise.all(recount.slice(i, i + 8).map(async (p) => adsOf.set(String(p._id), await col('ads').countDocuments({ projectIds: p._id }))));
  }
  const rows = projects.map((p) => {
    const id = String(p._id);
    const l = leadsOf.get(id) || {};
    const j = jobsOf.get(id) || {};
    const { _id, ...counts } = { ...ZERO, ...l };
    return { _id: p._id, workspaceId: ws, ...counts, ads: adsOf.has(id) ? adsOf.get(id) : prev.get(id)?.ads || 0, runs: j.runs || 0, lastRunAt: j.lastRunAt || null, at: started };
  });
  for (let i = 0; i < rows.length; i += 1000) {
    await col('projectstats').bulkWrite(rows.slice(i, i + 1000).map((row) => ({ replaceOne: { filter: { _id: row._id }, replacement: row, upsert: true } })), { ordered: false });
  }
  await col('projectstats').deleteMany({ workspaceId: ws, at: { $lt: started } }); // projects deleted meanwhile
  return { took: Date.now() - started.getTime(), started, projects: rows.length };
}

/** One count at a time per account (across all processes): false when another one is running. */
async function takeLock(ws) {
  const now = new Date();
  try {
    const got = await col('statsmeta').findOneAndUpdate(
      { _id: ws, $or: [{ lockUntil: null }, { lockUntil: { $exists: false } }, { lockUntil: { $lt: now } }] },
      { $set: { lockUntil: new Date(now.getTime() + LOCK_MS) } },
      { upsert: true, returnDocument: 'after' },
    );
    return !!got;
  } catch (e) {
    if (e.code === 11000) return false; // the row exists and is locked
    throw e;
  }
}

/** Count the account now if nobody else is. Returns true when this call counted. */
export async function refreshAccount(ws) {
  if (!(await takeLock(ws))) return false;
  try {
    const { took, started } = await countAccount(ws);
    await col('statsmeta').updateOne({ _id: ws }, { $set: { at: started, took, lockUntil: null } });
    return true;
  } catch (e) {
    await col('statsmeta').updateOne({ _id: ws }, { $set: { lockUntil: null } }).catch(() => {});
    throw e;
  }
}

/** Something changed for this account (a search, an upload, a delete): count again on the next view. */
export async function statsChanged(ws) {
  if (ws) await col('statsmeta').updateOne({ _id: ws }, { $set: { dirtyAt: new Date() } }).catch(() => {});
}

/** The stored rows of these projects, refreshed as described at the top. Map projectId → row. */
async function rowsFor(ws, ids) {
  let meta = await col('statsmeta').findOne({ _id: ws });
  if (!meta?.at) {
    // never counted: count now (or wait for the count another process is doing)
    if (!(await refreshAccount(ws))) {
      for (let waited = 0; waited < FIRST_WAIT_MS && !meta?.at; waited += 500) {
        await sleep(500);
        meta = await col('statsmeta').findOne({ _id: ws });
      }
    }
  } else if (!isFresh(meta)) {
    refreshAccount(ws).catch((e) => log('warn', `Project numbers: ${e.message}`));
  }
  const rows = await col('projectstats').find({ workspaceId: ws, _id: { $in: ids } }).toArray();
  return new Map(rows.map((x) => [String(x._id), x]));
}

/** The old way: one project counted right now (a project newer than the last count). */
export async function projectStatsLive(p) {
  const pid = p._id;
  const ws = p.workspaceId;
  const base = { workspaceId: ws, projectIds: pid };
  const [leads, withContact, withEmail, noContact, pending, stopped, failed, done, ads, jobs] = await Promise.all([
    col('leads').countDocuments(base),
    col('leads').countDocuments({ ...base, ...CONTACT }),
    col('leads').countDocuments({ ...base, 'emails.0': { $exists: true } }),
    col('leads').countDocuments({ ...base, scrapeStatus: 'done', 'emails.0': { $exists: false }, 'phones.0': { $exists: false }, 'whatsapp.0': { $exists: false } }),
    col('leads').countDocuments({ ...base, scrapeStatus: { $in: ['pending', 'working'] } }),
    col('leads').countDocuments({ ...base, scrapeStatus: 'stopped' }),
    col('leads').countDocuments({ ...base, scrapeStatus: 'failed' }),
    col('leads').countDocuments({ ...base, scrapeStatus: 'done' }),
    col('ads').countDocuments({ projectIds: pid }),
    col('jobs').find({ projectId: pid }).project({ createdAt: 1 }).sort({ createdAt: -1 }).toArray(),
  ]);
  return { leads, withContact, withEmail, noContact, pending, stopped, failed, done, ads, runs: jobs.length, lastRunAt: jobs[0]?.createdAt || null };
}

/** Which projects have a search waiting or collecting right now (asked live — it is one small query). */
async function phasesOf(ws) {
  const jobs = await col('jobs').find({ workspaceId: ws, phase: { $in: ['queued', 'collecting'] } }).project({ projectId: 1, phase: 1 }).toArray();
  const out = new Map();
  for (const j of jobs) {
    const id = String(j.projectId);
    if (j.phase === 'collecting' || !out.has(id)) out.set(id, j.phase);
  }
  return out;
}

const LIVE_FALLBACK_MAX = 20;

/**
 * The numbers of these projects (all of one account): [{ leads, withContact, withEmail, noContact, pending,
 * stopped, failed, done, ads, runs, phase, lastRunAt }] in the same order. `fresh: true` counts the projects live
 * (a single project page right after a change).
 */
export async function statsForProjects(ws, projects) {
  if (!projects.length) return [];
  const [rows, phases] = await Promise.all([rowsFor(ws, projects.map((p) => p._id)), phasesOf(ws)]);
  let live = 0;
  let missing = false;
  const out = [];
  for (const p of projects) {
    let row = rows.get(String(p._id));
    if (!row) {
      missing = true;
      row = live++ < LIVE_FALLBACK_MAX ? await projectStatsLive(p) : ZERO;
    }
    const r = { ...ZERO, ...row };
    const job = phases.get(String(p._id));
    const phase = job || (r.pending ? 'scraping' : 'done');
    out.push({
      leads: r.leads, withContact: r.withContact, withEmail: r.withEmail, noContact: r.noContact, pending: r.pending, stopped: r.stopped, failed: r.failed, done: r.done,
      adLive: r.adLive, adRan: r.adRan, adNone: r.adNone,
      ads: r.ads, runs: r.runs, phase: r.stopped && phase === 'done' ? 'stopped' : phase, lastRunAt: r.lastRunAt || p.createdAt,
    });
  }
  if (missing) statsChanged(ws);
  return out;
}

/** One project's numbers (same shape as above). */
export async function projectStats(p) {
  return (await statsForProjects(p.workspaceId, [p]))[0];
}
