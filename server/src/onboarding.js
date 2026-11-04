// Getting started: how far a new account has come, worked out from what it really did (no ticking by hand):
// signed up → email confirmed → extension connected → first search → first leads → first export.
// The welcome tour (dashboard) also records how far the person read: users.onboarding = { tourStep,
// tourStartedAt, tourDoneAt, tourSkippedAt, checklistHiddenAt }. The admin sees all of it per account.
import { col } from './db.js';
import { isTeamWorkspace } from './adlibCollector.js';

export const TOUR_STEPS = 4; // the welcome popup: 1 what it is · 2 the extension · 3 the first search · 4 the leads

const STEP_INFO = {
  signup: 'Created the account',
  email: 'Confirmed the email',
  extension: 'Connected the Chrome extension',
  search: 'Started the first search',
  leads: 'Got the first leads',
  export: 'Exported leads',
};

const min = (rows, key = 'at') => new Map(rows.map((r) => [String(r._id), r[key]]));

/**
 * The steps of several users at once (the admin's customer list) — a handful of queries in total, not per user.
 * Returns Map(userId → { steps:[{key,title,done,at}], done, total, tour, team }).
 */
export async function onboardingMany(users) {
  if (!users.length) return new Map();
  const wsIds = [...new Set(users.map((u) => String(u.workspaceId)))];
  const wsOids = users.map((u) => u.workspaceId);
  const [jobs, leads, tokens, pcs, wss] = await Promise.all([
    col('jobs').aggregate([{ $match: { workspaceId: { $in: wsOids } } }, { $group: { _id: '$workspaceId', at: { $min: { $ifNull: ['$batchAt', '$createdAt'] } }, n: { $sum: 1 } } }]).toArray(),
    col('leads').aggregate([{ $match: { workspaceId: { $in: wsOids } } }, { $group: { _id: '$workspaceId', at: { $min: '$createdAt' }, n: { $sum: 1 } } }]).toArray(),
    col('extokens').aggregate([{ $match: { userId: { $in: users.map((u) => u._id) } } }, { $group: { _id: '$userId', at: { $min: '$createdAt' } } }]).toArray(),
    col('pcs').aggregate([{ $match: { workspaceId: { $in: wsOids } } }, { $group: { _id: '$workspaceId', at: { $min: '$firstSeen' } } }]).toArray(),
    col('workspaces').find({ _id: { $in: wsOids } }, { projection: { firstExportAt: 1, exports: 1 } }).toArray(),
  ]);
  const firstJob = min(jobs);
  const firstLead = min(leads);
  const leadCount = min(leads, 'n');
  const firstToken = min(tokens);
  const firstPc = min(pcs);
  const wsOf = new Map(wss.map((w) => [String(w._id), w]));
  const wsById = new Map(users.map((u) => [String(u.workspaceId), u.workspaceId]));
  const team = new Map(await Promise.all(wsIds.map(async (id) => [id, await isTeamWorkspace(wsById.get(id)).catch(() => false)])));

  const out = new Map();
  for (const u of users) {
    const ws = String(u.workspaceId);
    const isTeam = u.role === 'admin' || team.get(ws);
    const ext = [firstToken.get(String(u._id)), firstPc.get(ws)].filter(Boolean).sort((a, b) => new Date(a) - new Date(b))[0] || null;
    const verified = u.emailVerified !== false;
    const raw = [
      ['signup', true, u.createdAt],
      ['email', verified, u.emailVerifiedAt || (verified ? u.createdAt : null)],
      // the team's searches run on the server — no extension needed, so no such step for them
      ...(isTeam ? [] : [['extension', !!ext, ext]]),
      ['search', firstJob.has(ws), firstJob.get(ws) || null],
      ['leads', (leadCount.get(ws) || 0) > 0, firstLead.get(ws) || null],
      ['export', !!wsOf.get(ws)?.firstExportAt, wsOf.get(ws)?.firstExportAt || null],
    ];
    const steps = raw.map(([key, done, at]) => ({ key, title: STEP_INFO[key], done: !!done, at: done ? at || null : null }));
    const o = u.onboarding || {};
    out.set(String(u._id), {
      steps,
      done: steps.filter((s) => s.done).length,
      total: steps.length,
      team: !!isTeam,
      tour: {
        step: Math.min(TOUR_STEPS, o.tourStep || 0),
        of: TOUR_STEPS,
        startedAt: o.tourStartedAt || null,
        doneAt: o.tourDoneAt || null,
        skippedAt: o.tourSkippedAt || null,
      },
      checklistHiddenAt: o.checklistHiddenAt || null,
    });
  }
  return out;
}

export async function onboardingOf(user) {
  return (await onboardingMany([user])).get(String(user._id));
}

/** For the person themself: their steps, and whether the welcome tour / checklist should show. */
export async function myOnboarding(user) {
  const o = await onboardingOf(user);
  const searched = o.steps.find((s) => s.key === 'search')?.done;
  const finished = o.done === o.total;
  return {
    ...o,
    // the tour opens by itself once: for a new account that hasn't searched yet and hasn't closed it before
    showTour: user.role !== 'admin' && !o.team && !o.tour.doneAt && !o.tour.skippedAt && !searched,
    showChecklist: user.role !== 'admin' && !o.team && !finished && !o.checklistHiddenAt,
  };
}

/** What the tour and the checklist report back: a step read, done, skipped, the checklist hidden. */
export async function recordOnboarding(user, { action, step } = {}) {
  const now = new Date();
  const set = {};
  const minDate = {};
  const max = {};
  if (action === 'tour-step') {
    minDate['onboarding.tourStartedAt'] = now;
    max['onboarding.tourStep'] = Math.max(1, Math.min(TOUR_STEPS, Math.round(Number(step) || 1)));
  } else if (action === 'tour-done') {
    minDate['onboarding.tourStartedAt'] = now;
    max['onboarding.tourStep'] = TOUR_STEPS;
    set['onboarding.tourDoneAt'] = now;
  } else if (action === 'tour-skip') {
    minDate['onboarding.tourStartedAt'] = now;
    set['onboarding.tourSkippedAt'] = now;
  } else if (action === 'hide-checklist') {
    set['onboarding.checklistHiddenAt'] = now;
  } else if (action === 'show-tour') {
    // "Show the tour again" from the checklist: it opens again without changing what was recorded
    return myOnboarding(user);
  } else {
    const e = new Error('Unknown action');
    e.status = 400;
    throw e;
  }
  const update = {};
  if (Object.keys(set).length) update.$set = set;
  if (Object.keys(minDate).length) update.$min = minDate;
  if (Object.keys(max).length) update.$max = max;
  await col('users').updateOne({ _id: user._id }, update);
  return myOnboarding(await col('users').findOne({ _id: user._id }));
}

/** An export happened (CSV, Excel or Google Sheet): the first one counts as the last getting-started step. */
export const markExport = (workspaceId) =>
  col('workspaces')
    .updateOne({ _id: workspaceId }, { $min: { firstExportAt: new Date() }, $set: { lastExportAt: new Date() }, $inc: { exports: 1 } })
    .catch(() => {});
