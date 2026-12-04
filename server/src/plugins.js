// Plugins: extra tools an account switches on (Plugins page). Each one adds its own section to the menu.
//
//   PLUGINS                the tools that exist (code)
//   settings 'plugins'     the admin's choice per plugin: published (shown at all) and who may use it
//                          access: 'everyone' | 'paid' (a paid or team plan) | 'team' (admins and the Internal plan)
//   workspace.plugins      { <id>: true } — the plugins this account installed
//
// /auth/me carries the plugins an account has on (installed AND still allowed) — the dashboard builds its menu
// from that; every plugin route checks it again on the server (requirePlugin).
import express from 'express';
import { col, httpError, log } from './db.js';
import { getPlan } from './billing.js';

export const PLUGINS = {
  googleAds: {
    name: 'Google Ads Leads',
    short: 'Find Bangladeshi businesses running Google ads — with their ads, dates and website contacts.',
    long: 'Search Google’s public ad library (Ads Transparency Center) by keyword. You get every Bangladeshi advertiser it finds, how many ads they run, when they started, whether they are advertising right now, and the phone, email, WhatsApp and Facebook page from their website.',
    path: '/google-ads',
    defaults: { published: true, access: 'team' },
  },
};
export const ACCESS = ['everyone', 'paid', 'team'];

export async function pluginSettings() {
  const doc = (await col('settings').findOne({ _id: 'plugins' })) || {};
  return Object.fromEntries(Object.entries(PLUGINS).map(([id, p]) => [id, { ...p.defaults, ...(doc[id] || {}) }]));
}

async function who(user) {
  const ws = await col('workspaces').findOne({ _id: user.workspaceId }, { projection: { plan: 1, plugins: 1 } });
  const plan = await getPlan(ws?.plan);
  const team = user.role === 'admin' || ws?.plan === 'internal' || !!plan.unlimited;
  return { ws, team, paid: team || Number(plan.price) > 0 };
}
/** Why this account can't use the plugin ('' = it can). */
function lockOf(conf, w) {
  if (!conf.published && !w.team) return 'Not available yet';
  if (conf.access === 'team' && !w.team) return 'Coming soon for customers';
  if (conf.access === 'paid' && !w.paid) return 'Comes with a paid plan';
  return '';
}

/** The plugins this account has on — installed and allowed. */
export async function activePlugins(user) {
  if (!user?.workspaceId) return [];
  const [conf, w] = await Promise.all([pluginSettings(), who(user)]);
  return Object.keys(PLUGINS).filter((id) => w.ws?.plugins?.[id] && !lockOf(conf[id], w));
}

/** Route guard: refuses (403) when this account doesn't have the plugin on. */
export async function requirePlugin(req, id) {
  if (!(await activePlugins(req.user)).includes(id)) throw httpError(403, `Turn on the ${PLUGINS[id]?.name || id} plugin first (Plugins page)`);
}

const r = express.Router();
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).then((out) => out !== undefined && !res.headersSent && res.json(out)).catch(next);

async function listFor(user) {
  const [conf, w] = await Promise.all([pluginSettings(), who(user)]);
  return Object.entries(PLUGINS)
    .filter(([id]) => conf[id].published || w.team)
    .map(([id, p]) => ({ id, name: p.name, short: p.short, long: p.long, path: p.path, installed: !!w.ws?.plugins?.[id], lock: lockOf(conf[id], w) }));
}

r.get('/plugins', ah(async (req) => ({ plugins: await listFor(req.user) })));

// install / remove: { on: true | false }
r.post('/plugins/:id', ah(async (req) => {
  const id = String(req.params.id);
  const item = (await listFor(req.user)).find((p) => p.id === id);
  if (!item) throw httpError(404, 'No such plugin');
  const on = req.body?.on !== false;
  if (on && item.lock) throw httpError(403, item.lock);
  await col('workspaces').updateOne({ _id: req.user.workspaceId }, on ? { $set: { [`plugins.${id}`]: true } } : { $unset: { [`plugins.${id}`]: '' } });
  return { plugins: await listFor(req.user), active: await activePlugins(req.user) };
}));

// ---------- admin ----------
const needAdmin = (req) => {
  if (req.user?.role !== 'admin') throw httpError(403, 'Only an admin can do this');
};
async function adminList() {
  const conf = await pluginSettings();
  const out = [];
  for (const [id, p] of Object.entries(PLUGINS)) {
    out.push({ id, name: p.name, short: p.short, ...conf[id], installs: await col('workspaces').countDocuments({ [`plugins.${id}`]: true }) });
  }
  return { plugins: out, access: ACCESS };
}
r.get('/admin/plugins', ah(async (req) => {
  needAdmin(req);
  return adminList();
}));
r.put('/admin/plugins/:id', ah(async (req) => {
  needAdmin(req);
  const id = String(req.params.id);
  if (!PLUGINS[id]) throw httpError(404, 'No such plugin');
  const set = {};
  if ('published' in (req.body || {})) set[`${id}.published`] = !!req.body.published;
  if (ACCESS.includes(req.body?.access)) set[`${id}.access`] = req.body.access;
  if (Object.keys(set).length) {
    await col('settings').updateOne({ _id: 'plugins' }, { $set: set }, { upsert: true });
    await log('info', `Plugin ${PLUGINS[id].name}: ${JSON.stringify(req.body)}`);
  }
  return adminList();
}));

export default r;
