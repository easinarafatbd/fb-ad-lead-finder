// Admin → Map users: everyone who signed up on (or used) the public map site — who they are, how they found us,
// what they did there, their map credits — and blocking (the shared PATCH /api/admin/users/:id { disabled }).
import express from 'express';
import { ObjectId } from 'mongodb';
import { col, httpError, log } from '../db.js';

const r = express.Router();
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).then((out) => out !== undefined && !res.headersSent && res.json(out)).catch(next);
const DAY = 864e5;
const oid = (id) => {
  try {
    return new ObjectId(String(id));
  } catch {
    throw httpError(404, 'No such user');
  }
};
// a map user: signed up on the map site, or opened the map at least once
const MAP_USERS = { $or: [{ 'about.site': 'map' }, { mapSeenAt: { $exists: true } }] };
const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function row(u, ws, n) {
  return {
    id: String(u._id),
    name: u.name || `${u.firstName || ''} ${u.lastName || ''}`.trim(),
    email: u.email,
    phone: u.phone || '',
    work: u.about?.work || '',
    heardFrom: u.about?.heardFrom || '',
    heardOther: u.about?.heardOther || '',
    site: u.about?.site || 'app',
    utm: u.about?.utm || {},
    referrer: u.about?.referrer || '',
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt || null,
    mapSeenAt: u.mapSeenAt || null,
    emailVerified: u.emailVerified !== false,
    disabled: !!u.disabled,
    role: u.role,
    credits: ws?.mapCredits || 0,
    share: ws?.mapShare ? { url: ws.mapShare.url, at: ws.mapShare.at } : null,
    plan: ws?.plan || '',
    reveals: n?.reveals || 0,
    events: n?.events || 0,
  };
}

async function rows(users) {
  const wsIds = users.map((u) => u.workspaceId);
  const ids = users.map((u) => u._id);
  const [wss, rev, ev] = await Promise.all([
    col('workspaces').find({ _id: { $in: wsIds } }, { projection: { mapCredits: 1, mapShare: 1, plan: 1 } }).toArray(),
    col('mapreveals').aggregate([{ $match: { workspaceId: { $in: wsIds } } }, { $group: { _id: '$workspaceId', n: { $sum: 1 } } }]).toArray(),
    col('mapevents').aggregate([{ $match: { userId: { $in: ids } } }, { $group: { _id: '$userId', n: { $sum: 1 } } }]).toArray(),
  ]);
  const wsBy = new Map(wss.map((w) => [String(w._id), w]));
  const revBy = new Map(rev.map((x) => [String(x._id), x.n]));
  const evBy = new Map(ev.map((x) => [String(x._id), x.n]));
  return users.map((u) => row(u, wsBy.get(String(u.workspaceId)), { reveals: revBy.get(String(u.workspaceId)) || 0, events: evBy.get(String(u._id)) || 0 }));
}

/** The numbers on top: sign-ups per day, who they are, where they came from, what they do on the map. */
r.get('/map-users/stats', ah(async (req) => {
  const days = Math.min(90, Math.max(7, Number(req.query.days) || 30));
  const since = new Date(Date.now() - days * DAY);
  const tz = 'Asia/Dhaka';
  const group = (field) => col('users').aggregate([{ $match: MAP_USERS }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }, { $sort: { n: -1 } }]).toArray();
  const [total, blocked, newIn, activeIn, byDay, work, heard, utm, events, eventsByDay, reveals, shares] = await Promise.all([
    col('users').countDocuments(MAP_USERS),
    col('users').countDocuments({ ...MAP_USERS, disabled: true }),
    col('users').countDocuments({ ...MAP_USERS, createdAt: { $gte: since } }),
    col('users').countDocuments({ mapSeenAt: { $gte: new Date(Date.now() - 7 * DAY) } }),
    col('users').aggregate([
      { $match: { ...MAP_USERS, createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: tz } }, n: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]).toArray(),
    group('about.work'),
    group('about.heardFrom'),
    group('about.utm.source'),
    col('mapevents').aggregate([{ $match: { at: { $gte: since } } }, { $group: { _id: '$type', n: { $sum: 1 }, users: { $addToSet: '$userId' } } }, { $project: { n: 1, users: { $size: '$users' } } }, { $sort: { n: -1 } }]).toArray(),
    col('mapevents').aggregate([
      { $match: { at: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$at', timezone: tz } }, n: { $sum: 1 }, users: { $addToSet: '$userId' } } },
      { $project: { n: 1, users: { $size: '$users' } } },
      { $sort: { _id: 1 } },
    ]).toArray(),
    col('mapreveals').countDocuments({}),
    col('mapshares').countDocuments({}),
  ]);
  const pick = (a) => a.filter((x) => x._id).map((x) => ({ key: x._id, n: x.n })).concat(a.some((x) => !x._id) ? [{ key: '', n: a.find((x) => !x._id).n }] : []);
  return {
    days, total, blocked, newIn, activeWeek: activeIn, reveals, shares,
    byDay: byDay.map((x) => ({ day: x._id, n: x.n })),
    work: pick(work), heard: pick(heard), utm: pick(utm),
    events: events.map((x) => ({ type: x._id, n: x.n, users: x.users })),
    activity: eventsByDay.map((x) => ({ day: x._id, n: x.n, users: x.users })),
  };
}));

// ---------- website analytics: read from Umami (docker-compose.yml) with the login in .env
const UMAMI = process.env.UMAMI_URL || 'http://fb-leads-umami:3000';
let umamiToken = null;
async function umami(path, retry = true) {
  if (!umamiToken) {
    const r = await fetch(`${UMAMI}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: process.env.UMAMI_USER || 'admin', password: process.env.UMAMI_PASSWORD }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) throw httpError(502, 'Could not log in to the analytics');
    umamiToken = (await r.json()).token;
  }
  const r = await fetch(`${UMAMI}${path}`, { headers: { authorization: `Bearer ${umamiToken}` }, signal: AbortSignal.timeout(8000) });
  if (r.status === 401 && retry) {
    umamiToken = null;
    return umami(path, false);
  }
  if (!r.ok) throw httpError(502, `Analytics: ${r.status}`);
  return r.json();
}
r.get('/map-users/site-stats', ah(async (req) => {
  const id = process.env.UMAMI_WEBSITE_ID;
  if (!id || !process.env.UMAMI_PASSWORD) return { configured: false };
  const days = Math.min(90, Math.max(1, Number(req.query.days) || 30));
  const endAt = Date.now();
  const startAt = endAt - days * DAY;
  const q = `startAt=${startAt}&endAt=${endAt}`;
  const metric = (type) => umami(`/api/websites/${id}/metrics?${q}&type=${type}&limit=10`).catch(() => []);
  const [stats, series, active, pages, referrers, countries, devices, events] = await Promise.all([
    umami(`/api/websites/${id}/stats?${q}`),
    umami(`/api/websites/${id}/pageviews?${q}&unit=day&timezone=Asia/Dhaka`).catch(() => ({ pageviews: [], sessions: [] })),
    umami(`/api/websites/${id}/active`).catch(() => ({})),
    metric('url'),
    metric('referrer'),
    metric('country'),
    metric('device'),
    metric('event'),
  ]);
  const val = (x) => (typeof x === 'object' && x ? x.value : x) || 0;
  return {
    configured: true,
    days,
    now: active.visitors ?? active.x ?? 0,
    pageviews: val(stats.pageviews),
    visitors: val(stats.visitors),
    visits: val(stats.visits),
    bounces: val(stats.bounces),
    totaltime: val(stats.totaltime),
    series: (series.pageviews || []).map((p, k) => ({ day: String(p.x).slice(0, 10), views: p.y, visitors: series.sessions?.[k]?.y || 0 })),
    pages, referrers, countries, devices, events,
  };
}));

/** The list: search (name, email, phone), filters, newest first (or last seen). */
r.get('/map-users', ah(async (req) => {
  const q = String(req.query.q || '').trim().slice(0, 80);
  const and = [MAP_USERS];
  if (q) and.push({ $or: ['email', 'name', 'phone'].map((k) => ({ [k]: { $regex: escRe(q), $options: 'i' } })) });
  if (req.query.work) and.push({ 'about.work': req.query.work === 'none' ? { $in: ['', null] } : String(req.query.work) });
  if (req.query.heard) and.push({ 'about.heardFrom': req.query.heard === 'none' ? { $in: ['', null] } : String(req.query.heard) });
  if (req.query.status === 'blocked') and.push({ disabled: true });
  if (req.query.status === 'active') and.push({ mapSeenAt: { $gte: new Date(Date.now() - 7 * DAY) } });
  if (req.query.status === 'unverified') and.push({ emailVerified: false });
  const sort = req.query.sort === 'seen' ? { mapSeenAt: -1, _id: -1 } : { createdAt: -1, _id: -1 };
  const page = Math.max(0, Number(req.query.page) || 0);
  const per = 50;
  const filter = { $and: and };
  const [users, total] = await Promise.all([
    col('users').find(filter, { projection: { passwordHash: 0 } }).sort(sort).skip(page * per).limit(per).toArray(),
    col('users').countDocuments(filter),
  ]);
  return { users: await rows(users), total, page, per };
}));

/** One user: everything above, their latest 300 actions, and the businesses they opened with credits. */
r.get('/map-users/:id', ah(async (req) => {
  const u = await col('users').findOne({ _id: oid(req.params.id) }, { projection: { passwordHash: 0 } });
  if (!u) throw httpError(404, 'No such user');
  const [[base], events, reveals, sessions] = await Promise.all([
    rows([u]),
    col('mapevents').find({ userId: u._id }).sort({ at: -1 }).limit(300).toArray(),
    col('mapreveals').find({ workspaceId: u.workspaceId }).sort({ at: -1 }).limit(200).toArray(),
    col('sessions').find({ userId: u._id }, { projection: { createdAt: 1, ip: 1, ua: 1 } }).sort({ createdAt: -1 }).limit(10).toArray(),
  ]);
  const names = new Map(
    (await col('pages').find({ pageId: { $in: reveals.map((x) => x.pageId) } }, { projection: { pageId: 1, pageName: 1, category: 1 } }).toArray()).map((p) => [p.pageId, p]),
  );
  return {
    ...base,
    events: events.map((e) => ({ type: e.type, data: e.data || {}, at: e.at, ip: e.ip || '' })),
    revealed: reveals.map((x) => ({ pageId: x.pageId, name: names.get(x.pageId)?.pageName || x.pageId, category: names.get(x.pageId)?.category || '', at: x.at })),
    sessions: sessions.map((s) => ({ at: s.createdAt, ip: s.ip || '', ua: s.ua || '' })),
  };
}));

/** Give or take map credits by hand. */
r.post('/map-users/:id/map-credits', ah(async (req) => {
  const u = await col('users').findOne({ _id: oid(req.params.id) }, { projection: { workspaceId: 1, email: 1 } });
  if (!u) throw httpError(404, 'No such user');
  const delta = Math.round(Number(req.body?.delta) || 0);
  if (!delta || Math.abs(delta) > 100000) throw httpError(400, 'Enter how many credits to add (or take with a minus)');
  const w = await col('workspaces').findOne({ _id: u.workspaceId }, { projection: { mapCredits: 1 } });
  const next = Math.max(0, (w?.mapCredits || 0) + delta);
  await col('workspaces').updateOne({ _id: u.workspaceId }, { $set: { mapCredits: next } });
  await log('info', `${req.user.email}: map credits ${delta > 0 ? '+' : ''}${delta} for ${u.email} (now ${next})`);
  return { credits: next };
}));

/** A fake or deleted post: take its credits back (as far as they are unspent) and let them post again. */
r.post('/map-users/:id/share-revoke', ah(async (req) => {
  const u = await col('users').findOne({ _id: oid(req.params.id) }, { projection: { workspaceId: 1, email: 1 } });
  if (!u) throw httpError(404, 'No such user');
  const w = await col('workspaces').findOne({ _id: u.workspaceId }, { projection: { mapCredits: 1, mapShare: 1 } });
  if (!w?.mapShare) throw httpError(400, 'This user has not shared yet');
  const take = Math.min(w.mapCredits || 0, w.mapShare.credits || 10);
  await col('workspaces').updateOne({ _id: u.workspaceId }, { $unset: { mapShare: '' }, $inc: { mapCredits: -take } });
  await col('mapshares').deleteOne({ url: w.mapShare.url });
  await log('info', `${req.user.email}: revoked the map share of ${u.email} (${w.mapShare.url}), -${take} credits`);
  return { credits: (w.mapCredits || 0) - take };
}));

export default r;
