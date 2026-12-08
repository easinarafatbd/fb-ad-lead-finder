// Ad check API (adCheck.js): check a project's / every project's pages for running ads, follow the progress,
// count the leads by ad status; the admin's switch for the automatic re-check.
import express from 'express';
import { ObjectId } from 'mongodb';
import { col, httpError, log } from './db.js';
import { isTeamWorkspace } from './adlibCollector.js';
import { updateSettings } from './settings.js';
import { ENGINE_WHY, engineState, liveCheck, runningRound } from './adCheck.js';
import { adAnalysis, adCalendar, adCalendarDay, compareRounds, compareRoundsRows, listCategories, adCheckOverview, adStatusCounts, batchStatus, cancelBatch, listRounds, startAdCheckBatch, updateAdCheckSettings } from './adCheck.js';

const r = express.Router();
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).then((out) => out !== undefined && !res.headersSent && res.json(out)).catch(next);
const oid = (id) => {
  try {
    return new ObjectId(String(id));
  } catch {
    throw httpError(400, 'Bad project id');
  }
};

/** Checks go through the team's proxies: the admin and the team (Internal plan) can start them. */
async function canCheck(req) {
  return req.user?.role === 'admin' || (await isTeamWorkspace(req.ws));
}
async function needCheck(req) {
  if (!(await canCheck(req))) throw httpError(403, 'Checking ads is for the admin and the team');
}
async function projectOf(req, id) {
  if (!id) return null;
  const p = await col('projects').findOne({ _id: oid(id), workspaceId: req.ws }, { projection: { _id: 1 } });
  if (!p) throw httpError(404, 'Project not found');
  return p._id;
}

// what this account can do + its running check (the Projects page shows the progress after a reload)
r.get('/ad-check', ah(async (req) => {
  const b = await col('adcheckbatches').findOne({ workspaceId: req.ws, state: 'running' }, { sort: { createdAt: -1 } });
  return { allowed: await canCheck(req), admin: req.user?.role === 'admin', current: await batchStatus(b), engine: await engineState() };
}));

// everything else of the Ad Tracker is for the admin and the team only — customers never see it
r.use('/ad-check', (req, res, next) => {
  canCheck(req).then((ok) => (ok ? next() : next(httpError(403, 'The Ad Tracker is for the admin only'))), next);
});

// the Live check tab: the engine, the check running now (how far, each project), or the last one
r.get('/ad-check/live', ah(async (req) => liveCheck(req.ws)));

// the engine's switch: { on: true | false } — off = nothing is checked until it is on again
r.put('/ad-check/engine', ah(async (req) => {
  await needCheck(req);
  await updateAdCheckSettings({ paused: req.body?.on === false });
  return liveCheck(req.ws);
}));

// the Ad Tracker scope: a project (?projectId=) and/or a category (?category= — the first category of a page)
const catOf = (v) => String(v || '').trim().slice(0, 120);

// leads by ad status — one project / one category, or all
r.get('/ad-check/counts', ah(async (req) => adStatusCounts(req.ws, await projectOf(req, req.query.projectId), catOf(req.query.category))));

// the categories of the leads (one project or all), biggest first — the category picker
r.get('/ad-check/categories', ah(async (req) => ({ categories: await listCategories(req.ws, await projectOf(req, req.query.projectId)) })));

// "Check ads": { projectId? (none = every project), only: 'unchecked' | 'all' }
r.post('/ad-check/batches', ah(async (req) => {
  await needCheck(req);
  // the engine must have its own IPs and be on — a re-check never runs on the searches' IPs
  const engine = await engineState();
  if (!engine.ready) throw Object.assign(httpError(409, ENGINE_WHY[engine.why]), { engine: engine.why });
  // one check at a time, for everybody (the engine is shared)
  const run = await runningRound();
  if (run) {
    const { b, st } = run;
    const mine = String(b.workspaceId) === String(req.ws);
    throw httpError(409, `${mine ? 'A check is already running' : 'Another check is running'} (${st.done.toLocaleString('en')} of ${st.total.toLocaleString('en')} pages) — only one at a time. Wait for it${mine ? ' or stop it' : ''} first.`);
  }
  const projectId = await projectOf(req, req.body?.projectId);
  const only = ['all', 'checked'].includes(req.body?.only) ? req.body.only : 'unchecked';
  const b = await startAdCheckBatch({ ws: req.ws, userId: req.user._id, projectId, only, category: catOf(req.body?.category) });
  return batchStatus(b);
}));

// the rounds (each manual check, with what it found) — one project / one category, or all
r.get('/ad-check/rounds', ah(async (req) => ({ rounds: await listRounds(req.ws, await projectOf(req, req.query.projectId), 50, catOf(req.query.category)) })));

// the calendar: a month's days (?month=YYYY-MM), one day's detail (?date=YYYY-MM-DD) — one project / category or all
r.get('/ad-check/calendar', ah(async (req) => adCalendar(req.ws, String(req.query.month || ''), await projectOf(req, req.query.projectId), catOf(req.query.category))));
r.get('/ad-check/calendar/day', ah(async (req) => adCalendarDay(req.ws, String(req.query.date || ''), await projectOf(req, req.query.projectId), catOf(req.query.category))));

// the analysis: ?from=YYYY-MM&to=YYYY-MM&category=&projectId=
r.get('/ad-check/analysis', ah(async (req) =>
  adAnalysis(req.ws, { from: String(req.query.from || ''), to: String(req.query.to || ''), category: String(req.query.category || ''), projectId: await projectOf(req, req.query.projectId) }),
));

// two rounds side by side: ?a=&b= (round ids) &group=started|stopped|continued|quiet|notCompared &page=
r.get('/ad-check/compare', ah(async (req) => compareRounds(req.ws, req.query.a, req.query.b, { group: String(req.query.group || ''), page: req.query.page })));

const csvCell = (v) => {
  let s = Array.isArray(v) ? v.join(' | ') : String(v ?? '');
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // never a formula in Excel
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const STATUS_TEXT = { live: 'Running ads', ran: 'Ran before', none: 'No ads', noid: 'No Ad Library page', failed: 'Could not check' };
const GROUP_TEXT = { started: 'Started ads', stopped: 'Stopped ads', continued: 'Still running', quiet: 'Still no ads', notCompared: 'Not compared' };
r.get('/ad-check/compare.csv', ah(async (req, res) => {
  const group = String(req.query.group || '');
  const { a, b, rows } = await compareRoundsRows(req.ws, req.query.a, req.query.b, group);
  const day = (d) => new Date(d).toISOString().slice(0, 10);
  const head = ['Page', 'Facebook link', 'Category', 'Change', `Result ${day(a.createdAt)}`, `Ads ${day(a.createdAt)}`, `Result ${day(b.createdAt)}`, `Ads ${day(b.createdAt)}`, 'Phones', 'Emails', 'Website'];
  const lines = [head.join(','), ...rows.map((x) => [
    x.lead.pageName || x._id, x.lead.pageUrl || '', x.cat || x.lead.category || '', GROUP_TEXT[x.g] || x.g,
    STATUS_TEXT[x.A?.s] || '—', x.A ? x.aN : '', STATUS_TEXT[x.B?.s] || '—', x.B ? x.bN : '',
    x.lead.phones || [], x.lead.emails || [], x.lead.website || '',
  ].map(csvCell).join(','))];
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="ad-rounds-${GROUP_TEXT[group] ? group : 'all'}-${day(a.createdAt)}-vs-${day(b.createdAt)}.csv"`);
  res.send(`﻿${lines.join('\n')}`);
}));

// the admin: how many IPs the Ad check keeps for itself (0 = shares them with the searches)
r.put('/ad-check/admin/engine', ah(async (req) => {
  needAdmin(req);
  const n = Math.max(0, Math.min(50, Math.round(Number(req.body?.reserve) || 0)));
  await updateSettings({ adCheckReserve: n });
  await log('info', `Ad check: ${n ? `${n} IPs set aside for it alone` : 'shares the IPs with the searches again'}`);
  return adCheckOverview();
}));

r.get('/ad-check/batches/:id', ah(async (req) => {
  const b = await col('adcheckbatches').findOne({ _id: String(req.params.id), workspaceId: req.ws });
  if (!b) throw httpError(404, 'Check not found');
  return batchStatus(b);
}));

r.delete('/ad-check/batches/:id', ah(async (req) => {
  await needCheck(req);
  const out = await cancelBatch(req.ws, req.params.id);
  if (!out) throw httpError(404, 'Check not found');
  return out;
}));

// ---------- admin: the automatic re-check ----------
const needAdmin = (req) => {
  if (req.user?.role !== 'admin') throw httpError(403, 'Only an admin can do this');
};
r.get('/ad-check/admin', ah(async (req) => {
  needAdmin(req);
  return adCheckOverview();
}));
r.put('/ad-check/admin', ah(async (req) => {
  needAdmin(req);
  await updateAdCheckSettings(req.body || {});
  return adCheckOverview();
}));

export default r;
