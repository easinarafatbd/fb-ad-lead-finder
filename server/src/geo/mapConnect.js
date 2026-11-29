// "Connect Facebook" / "Connect LinkedIn" on the public map: +10 free credits each, once per account.
// A plain OAuth login with the smallest permission (just who you are): we keep the account's id and name only,
// never a token. One Facebook / LinkedIn account counts once, on one of our accounts (socialLinks is unique).
//
//   POST /api/map/connect/:provider             signed in   → { url } to open (website: same tab; app: in-app browser)
//   GET  /api/map/connect/:provider/callback    anyone      the provider sends the visitor back here; the state
//                                                           (made by the POST, 15 minutes, one use) says who it is
//
// Switched on by the env: FACEBOOK_APP_ID + FACEBOOK_APP_SECRET, LINKEDIN_CLIENT_ID + LINKEDIN_CLIENT_SECRET.
// The callback URL to register with each: https://map.specter.monster/api/map/connect/<facebook|linkedin>/callback
import crypto from 'node:crypto';
import express from 'express';
import { col, httpError, log } from '../db.js';

export const CONNECT_BONUS = { facebook: 10, linkedin: 10 };
const APP_RETURN = 'bdadmap://credits';
const FB = 'https://www.facebook.com/v19.0/dialog/oauth';
const FB_GRAPH = 'https://graph.facebook.com/v19.0';

const keys = (p) =>
  p === 'facebook'
    ? { id: process.env.FACEBOOK_APP_ID, secret: process.env.FACEBOOK_APP_SECRET }
    : p === 'linkedin'
      ? { id: process.env.LINKEDIN_CLIENT_ID, secret: process.env.LINKEDIN_CLIENT_SECRET }
      : {};
/** Is this provider set up (its keys are in the env)? */
export const connectReady = (p) => !!(keys(p).id && keys(p).secret);

const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).then((out) => out !== undefined && !res.headersSent && res.json(out)).catch(next);
const known = (p) => {
  if (!(p in CONNECT_BONUS)) throw httpError(404, 'Not found');
  return p;
};
// the map's own address, as the visitor reached it (map.specter.monster, or map.localhost on a preview)
const originOf = (req) => {
  const host = req.get('host');
  return `${/^(localhost|127\.|[^:]*\.localhost)/.test(host) ? req.protocol : 'https'}://${host}`;
};

/** Signed in: start a connect. */
export const connectRoutes = express.Router();
connectRoutes.post('/map/connect/:provider', ah(async (req) => {
  const provider = known(req.params.provider);
  if (!connectReady(provider)) throw httpError(503, 'Connecting this account is not open yet — try again soon.');
  const ws = await col('workspaces').findOne({ _id: req.user.workspaceId }, { projection: { mapBonus: 1 } });
  if (ws?.mapBonus?.[provider]) throw httpError(409, 'You already connected this account.');
  const state = crypto.randomBytes(24).toString('hex');
  const redirectUri = `${originOf(req)}/api/map/connect/${provider}/callback`;
  const client = req.body?.client === 'app' ? 'app' : 'web';
  await col('mapoauth').insertOne({ _id: state, provider, userId: req.user._id, workspaceId: req.user.workspaceId, email: req.user.email, redirectUri, client, at: new Date() });
  const { id } = keys(provider);
  const q = new URLSearchParams({ client_id: id, redirect_uri: redirectUri, state, response_type: 'code' });
  if (provider === 'facebook') q.set('scope', 'public_profile');
  else q.set('scope', 'openid profile');
  return { url: provider === 'facebook' ? `${FB}?${q}` : `https://www.linkedin.com/oauth/v2/authorization?${q}` };
}));

async function getJson(url, init) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || j.error_description || j.error || `HTTP ${r.status}`);
  return j;
}

/** The provider's answer → who the visitor is on it: { id, name }. Only the id and name are kept. */
async function whoIs(provider, code, redirectUri) {
  const { id, secret } = keys(provider);
  if (provider === 'facebook') {
    const t = await getJson(`${FB_GRAPH}/oauth/access_token?${new URLSearchParams({ client_id: id, client_secret: secret, redirect_uri: redirectUri, code })}`);
    const me = await getJson(`${FB_GRAPH}/me?${new URLSearchParams({ fields: 'id,name', access_token: t.access_token })}`);
    return { id: String(me.id || ''), name: String(me.name || '') };
  }
  const t = await getJson('https://www.linkedin.com/oauth/v2/accessToken', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: id, client_secret: secret }),
  });
  const me = await getJson('https://api.linkedin.com/v2/userinfo', { headers: { authorization: `Bearer ${t.access_token}` } });
  return { id: String(me.sub || ''), name: String(me.name || [me.given_name, me.family_name].filter(Boolean).join(' ')) };
}

/** Anyone (the provider redirects here): check, link, give the credits, send the visitor back to the map or the app. */
export const connectCallbackRoutes = express.Router();
connectCallbackRoutes.get('/map/connect/:provider/callback', ah(async (req, res) => {
  const provider = known(req.params.provider);
  const st = await col('mapoauth').findOneAndDelete({ _id: String(req.query.state || ''), provider });
  const back = (params) => {
    const q = new URLSearchParams({ connect: provider, ...params });
    res.redirect(st?.client === 'app' ? `${APP_RETURN}?${q}` : `${originOf(req)}/map?${q}`);
  };
  if (!st) return back({ error: 'This link expired — please try again.' });
  if (req.query.error || !req.query.code) return back({ error: 'Connecting was cancelled.' });

  let who;
  try {
    who = await whoIs(provider, String(req.query.code), st.redirectUri);
  } catch (e) {
    await log('warn', `Map connect ${provider} for ${st.email}: ${e.message}`);
    return back({ error: 'Could not connect right now — please try again.' });
  }
  if (!who.id) return back({ error: 'Could not connect right now — please try again.' });

  try {
    await col('socialLinks').insertOne({ provider, socialId: who.id, name: who.name.slice(0, 80), workspaceId: st.workspaceId, userId: st.userId, at: new Date() });
  } catch (e) {
    if (e.code !== 11000) throw e;
    const other = await col('socialLinks').findOne({ provider, socialId: who.id }, { projection: { workspaceId: 1 } });
    if (String(other?.workspaceId) !== String(st.workspaceId)) {
      return back({ error: `This ${provider === 'facebook' ? 'Facebook' : 'LinkedIn'} account is already connected to another account.` });
    }
  }
  const w = await col('workspaces').findOneAndUpdate(
    { _id: st.workspaceId, [`mapBonus.${provider}`]: { $exists: false } },
    { $set: { [`mapBonus.${provider}`]: new Date() }, $inc: { mapCredits: CONNECT_BONUS[provider] } },
    { returnDocument: 'after', projection: { mapCredits: 1 } },
  );
  if (w) {
    await col('mapevents')
      .insertOne({ userId: st.userId, workspaceId: st.workspaceId, type: 'bonus', data: { kind: provider, credits: CONNECT_BONUS[provider] }, at: new Date(), ip: req.get('cf-connecting-ip') || req.ip || '' })
      .catch(() => {});
    await log('info', `Map connect: ${st.email} connected ${provider} (+${CONNECT_BONUS[provider]} credits)`);
  }
  return back({ ok: '1', credits: String(w ? CONNECT_BONUS[provider] : 0) });
}));
