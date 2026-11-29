// Ad check API (adCheck.js): check a project's / every project's pages for running ads, follow the progress,
// count the leads by ad status; the admin's switch for the automatic re-check.
import express from 'express';
import { ObjectId } from 'mongodb';
import { col, httpError } from './db.js';
import { isTeamWorkspace } from './adlibCollector.js';
import { adCheckOverview, adStatusCounts, batchStatus, cancelBatch, startAdCheckBatch, updateAdCheckSettings } from './adCheck.js';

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
  return { allowed: await canCheck(req), admin: req.user?.role === 'admin', current: await batchStatus(b) };
}));

// leads by ad status — one project (?projectId=) or all
r.get('/ad-check/counts', ah(async (req) => adStatusCounts(req.ws, await projectOf(req, req.query.projectId))));

// "Check ads": { projectId? (none = every project), only: 'unchecked' | 'all' }
r.post('/ad-check/batches', ah(async (req) => {
  await needCheck(req);
  const running = await col('adcheckbatches').findOne({ workspaceId: req.ws, state: 'running' }, { sort: { createdAt: -1 } });
  if (running) {
    const st = await batchStatus(running);
    if (st.state === 'running') throw httpError(409, `A check is already running (${st.done.toLocaleString('en')} of ${st.total.toLocaleString('en')}) — wait for it or stop it first`);
  }
  const projectId = await projectOf(req, req.body?.projectId);
  const only = req.body?.only === 'all' ? 'all' : 'unchecked';
  const b = await startAdCheckBatch({ ws: req.ws, userId: req.user._id, projectId, only });
  return batchStatus(b);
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
