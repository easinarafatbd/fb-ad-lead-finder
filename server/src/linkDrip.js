// Upload a file of Facebook Page links (Paste links → Upload file). The whole list is saved on the server, then
// the engine adds it to the page queue one batch at a time: `batchSize` links, then `gapSec` seconds, and after
// every `bigEvery` links a longer break of `bigGapSec`. Only the adding is paced — the added Pages are read by
// the same readers with the same proxy rules as any paste (Settings → Worker / Proxy), nothing changes there.
// Team accounts and the admin only. Survives restarts: `sent` says how far it got, a batch is never added twice.
import { activity, col, httpError, log } from './db.js';
import { parseFbLink, splitLinks } from './fbLinks.js';
import { addLinkPages, linksTitle } from './linkImport.js';
import { createLinksProject } from './projects.js';
import { statsForProjects } from './projectStats.js';

export const DRIP_MAX = 100000;
const LOCK_MS = 10 * 60e3; // a batch that is being added; if the engine stops mid-batch, it is tried again after this
const URL_IN_LINE = /(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:facebook|fb)\.(?:com|me)\/[^\s,;"'<>()]*/gi;

const int = (v, min, max, def) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
};

/** The pacing a person typed → safe numbers. */
export function cleanPacing(b = {}) {
  const batchSize = int(b.batchSize, 1, 10000, 1000);
  const bigEvery = int(b.bigEvery, 0, DRIP_MAX, 10000);
  return {
    batchSize,
    gapSec: int(b.gapSec, 0, 86400, 30),
    bigEvery: bigEvery && bigEvery < batchSize ? batchSize : bigEvery, // 0 = no long break
    bigGapSec: int(b.bigGapSec, 0, 86400, 300),
  };
}

/**
 * A file's text → unique Pages. TXT: like a paste (one link per line, or commas between). CSV: only the
 * Facebook links in it — the other cells (names, phones, a header row) are not taken for usernames.
 */
export function parseLinkFile(text, kind = 'txt') {
  const csv = kind === 'csv';
  const entries = [];
  let noLink = 0;
  for (const line of String(text || '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (csv) {
      const urls = line.match(URL_IN_LINE);
      if (urls) entries.push(...urls);
      else noLink++;
    } else entries.push(...splitLinks(line));
  }
  const seen = new Set();
  const pages = [];
  const invalid = [];
  let duplicates = 0;
  for (const input of entries) {
    const r = parseFbLink(input);
    if (r.error) invalid.push({ input: input.slice(0, 200), reason: r.error });
    else if (seen.has(r.pageId)) duplicates++;
    else {
      seen.add(r.pageId);
      pages.push({ ...r, input: input.slice(0, 300) });
    }
  }
  return { pages: pages.slice(0, DRIP_MAX), tooMany: Math.max(0, pages.length - DRIP_MAX), invalid, duplicates, noLink };
}

/** What an upload would do — nothing is saved. */
export function previewFile(text, kind) {
  const p = parseLinkFile(text, kind);
  return {
    valid: p.pages.length, duplicates: p.duplicates, invalidCount: p.invalid.length, invalid: p.invalid.slice(0, 50),
    noLink: p.noLink, tooMany: p.tooMany, max: DRIP_MAX,
  };
}

/** Saves the upload: a links project, every link (in order) and the pacing. The first batch goes in right away. */
export async function createDrip({ ws, userId, text, kind, name, pacing }) {
  const p = parseLinkFile(text, kind);
  if (!p.pages.length) throw httpError(400, p.invalid.length ? `No Facebook Page link found — ${p.invalid[0].reason}` : 'No Facebook Page link found in this file');
  const title = linksTitle(name);
  const projectId = await createLinksProject(ws, title);
  const now = new Date();
  const { insertedId: dripId } = await col('linkdrips').insertOne({
    workspaceId: ws, userId, projectId, name: title, ...cleanPacing(pacing), total: p.pages.length, sent: 0, batches: 0,
    state: 'running', nextAt: now, createdAt: now, stats: { valid: p.pages.length, invalid: p.invalid.length, duplicates: p.duplicates, noLink: p.noLink },
  });
  for (let i = 0; i < p.pages.length; i += 5000) {
    await col('linkdripitems').insertMany(p.pages.slice(i, i + 5000).map((pg, k) => ({ dripId, i: i + k, pageId: pg.pageId, pageUrl: pg.pageUrl, username: pg.username || '', input: pg.input })), { ordered: false });
  }
  await activity('queued', `Uploaded links: "${title}" — ${p.pages.length} Pages, added ${cleanPacing(pacing).batchSize} at a time`, { workspaceId: ws, projectId });
  return { id: String(dripId), projectId: String(projectId), name: title, total: p.pages.length };
}

/** After adding links [from, to): the wait before the next batch — the long break when a `bigEvery` mark was passed. */
export function waitAfter(d, from, to) {
  const crossed = d.bigEvery > 0 && Math.floor(to / d.bigEvery) > Math.floor(from / d.bigEvery);
  return { sec: crossed ? Math.max(d.gapSec, d.bigGapSec) : d.gapSec, longBreak: crossed };
}

/** Adds the next batch of one upload. */
async function sendBatch(d) {
  const from = d.sent;
  const to = Math.min(d.total, from + d.batchSize);
  const batch = d.batches + 1;
  // a batch already added (the engine stopped before it could note it) is not added again
  const had = await col('jobs').findOne({ dripId: d._id, dripBatch: batch }, { projection: { _id: 1 } });
  if (!had) {
    const rows = await col('linkdripitems').find({ dripId: d._id, i: { $gte: from, $lt: to } }).sort({ i: 1 }).toArray();
    const pages = rows.map((r) => ({ pageId: r.pageId, pageUrl: r.pageUrl, ...(r.username ? { username: r.username } : {}), input: r.input }));
    if (pages.length) {
      const title = `${d.name} — batch ${batch}`;
      await addLinkPages({ ws: d.workspaceId, userId: d.userId, pages, projectId: d.projectId, title, stats: { valid: pages.length, invalid: 0, duplicates: 0 }, job: { dripId: d._id, dripBatch: batch } });
    }
  }
  const done = to >= d.total;
  const wait = waitAfter(d, from, to);
  const now = Date.now();
  await col('linkdrips').updateOne({ _id: d._id }, { $set: { sent: to, batches: batch, lastBatchAt: new Date(now), lastError: '', longBreak: !done && wait.longBreak } });
  if (done) await col('linkdrips').updateOne({ _id: d._id, state: 'running' }, { $set: { state: 'done', doneAt: new Date(now), nextAt: null } });
  else await col('linkdrips').updateOne({ _id: d._id, state: 'running' }, { $set: { nextAt: new Date(now + wait.sec * 1000) } });
  if (done) await col('linkdripitems').deleteMany({ dripId: d._id });
}

/** Engine, every few seconds: each running upload whose wait is over adds its next batch. */
export async function tickLinkDrips() {
  for (let n = 0; n < 50; n++) {
    const now = new Date();
    const d = await col('linkdrips').findOneAndUpdate(
      { state: 'running', nextAt: { $lte: now } },
      { $set: { nextAt: new Date(now.getTime() + LOCK_MS) } },
      { sort: { nextAt: 1 } },
    );
    if (!d) return;
    try {
      await sendBatch(d);
    } catch (e) {
      log('warn', `Uploaded links "${d.name}": ${e.message}`);
      await col('linkdrips').updateOne({ _id: d._id, state: 'running' }, { $set: { nextAt: new Date(Date.now() + 60e3), lastError: e.message } });
    }
  }
}

/** The account's uploads, newest first, with how many of their Pages are read. */
export async function listDrips(ws) {
  const drips = await col('linkdrips').find({ workspaceId: ws }).sort({ createdAt: -1 }).limit(10).toArray();
  // the numbers come from the counted project numbers (projectStats.js), not a count of the leads each time
  const stats = await statsForProjects(ws, drips.map((d) => ({ _id: d.projectId, workspaceId: ws, createdAt: d.createdAt })));
  const out = [];
  for (const [k, d] of drips.entries()) {
    const c = { added: stats[k].leads, read: stats[k].done + stats[k].failed };
    out.push({
      id: String(d._id), projectId: String(d.projectId), name: d.name, state: d.state, total: d.total, sent: d.sent, batches: d.batches,
      totalBatches: Math.ceil(d.total / d.batchSize), batchSize: d.batchSize, gapSec: d.gapSec, bigEvery: d.bigEvery, bigGapSec: d.bigGapSec,
      nextAt: d.state === 'running' ? d.nextAt : null, longBreak: !!d.longBreak, lastError: d.lastError || '', createdAt: d.createdAt, doneAt: d.doneAt || null,
      read: c.read || 0, added: c.added || 0, stats: d.stats,
    });
  }
  return out;
}

/** Pause / resume / cancel an upload. Cancel keeps what was added; the rest is never added. */
export async function controlDrip(ws, id, action) {
  const d = await col('linkdrips').findOne({ _id: id, workspaceId: ws });
  if (!d) throw httpError(404, 'Upload not found');
  if (['done', 'cancelled'].includes(d.state)) throw httpError(409, 'This upload is finished');
  if (action === 'pause') await col('linkdrips').updateOne({ _id: id, state: 'running' }, { $set: { state: 'paused' } });
  else if (action === 'resume') await col('linkdrips').updateOne({ _id: id, state: 'paused' }, { $set: { state: 'running', nextAt: new Date() } });
  else if (action === 'cancel') {
    await col('linkdrips').updateOne({ _id: id }, { $set: { state: 'cancelled', nextAt: null, doneAt: new Date() } });
    await col('linkdripitems').deleteMany({ dripId: id });
    await activity('stopped', `Uploaded links "${d.name}": cancelled after ${d.sent} of ${d.total}`, { workspaceId: ws, projectId: d.projectId });
  } else throw httpError(400, 'Unknown action');
  return { ok: true };
}
