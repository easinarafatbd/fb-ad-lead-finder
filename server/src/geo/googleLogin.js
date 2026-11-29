// "Continue with Google" on the public map (website and Android app): log in, or make an account, with a Google
// account. Asks only for who you are (openid email profile). Keeps the Google account id, name and email — never a
// Google token. Google has checked the email, so the account needs no email code.
//
//   GET  /api/map/google?client=web|app      anyone   → Google's sign-in page
//   GET  /api/map/google/callback            anyone   Google sends the visitor back here
//        website: logged in (cookie), back to /map
//        app:     back to bdadmap://google?code=… — a one-time code (2 minutes) that the app trades for its login:
//   POST /api/auth/google/app {code}          anyone   → the session cookie, like /auth/login
//
// Switched on by the env: GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET.
// The redirect URI registered with Google: https://map.specter.monster/api/map/google/callback
import crypto from 'node:crypto';
import express from 'express';
import { col, log } from '../db.js';
import { createUser, sameOrigin, signupOpen, startSession } from '../auth.js';

const APP_RETURN = 'bdadmap://google';
const CODE_MS = 2 * 60e3;
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const keys = () => ({ id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET });
export const googleReady = () => !!(keys().id && keys().secret);

const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).then((out) => out !== undefined && !res.headersSent && res.json(out)).catch(next);
const originOf = (req) => {
  const host = req.get('host');
  return `${/^(localhost|127\.|[^:]*\.localhost)/.test(host) ? req.protocol : 'https'}://${host}`;
};

async function getJson(url, init) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error_description || j.error?.message || j.error || `HTTP ${r.status}`);
  return j;
}

/** Google's answer → { sub, email, name, given_name, family_name } of a checked email. */
async function whoIs(code, redirectUri) {
  const { id, secret } = keys();
  const t = await getJson('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri, client_id: id, client_secret: secret }),
  });
  const me = await getJson('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${t.access_token}` } });
  if (!me.sub || !me.email || me.email_verified === false) throw new Error('no checked email');
  return me;
}

/** The account for this Google login: the one already linked, else the one with this email, else a new one. */
async function userFor(g, client) {
  const email = String(g.email).trim().toLowerCase();
  let user = (await col('users').findOne({ googleId: String(g.sub) })) || (await col('users').findOne({ email }));
  if (user) {
    if (user.disabled) return { error: 'This account is disabled.' };
    const set = { lastLoginAt: new Date(), emailVerified: true };
    if (!user.googleId) set.googleId = String(g.sub);
    await col('users').updateOne({ _id: user._id }, { $set: set });
    return { user };
  }
  if (!(await signupOpen())) return { error: 'Sign-up is closed right now.' };
  const cut = (v) => String(v || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const firstName = cut(g.given_name) || cut(g.name).split(' ')[0] || email.split('@')[0];
  const lastName = cut(g.family_name);
  user = await createUser({
    email,
    name: [firstName, lastName].filter(Boolean).join(' '),
    password: crypto.randomBytes(24).toString('base64url'), // nobody knows it; "Forgot password" can set one
    role: 'member',
    emailVerified: true,
    profile: {
      firstName, lastName, googleId: String(g.sub), lastLoginAt: new Date(),
      about: { site: 'map', work: '', heardFrom: '', heardOther: '', utm: { source: client === 'app' ? 'android-app' : 'google-signin', medium: client === 'app' ? 'app' : '', campaign: '' }, referrer: '', landing: client === 'app' ? 'app' : 'google' },
    },
  });
  await log('info', `New sign-up with Google: ${email} (${client})`);
  return { user, created: true };
}

export const googleRoutes = express.Router();

googleRoutes.get('/map/google', ah(async (req, res) => {
  const client = req.query.client === 'app' ? 'app' : 'web';
  if (!googleReady()) {
    const q = new URLSearchParams({ error: 'Google sign-in is not open yet — use your email for now.' });
    return res.redirect(client === 'app' ? `${APP_RETURN}?${q}` : `${originOf(req)}/map?google=0&${q}`);
  }
  const state = crypto.randomBytes(24).toString('hex');
  const redirectUri = `${originOf(req)}/api/map/google/callback`;
  await col('mapoauth').insertOne({ _id: state, provider: 'google', client, redirectUri, at: new Date() });
  const q = new URLSearchParams({ client_id: keys().id, redirect_uri: redirectUri, response_type: 'code', scope: 'openid email profile', state, prompt: 'select_account' });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
}));

googleRoutes.get('/map/google/callback', ah(async (req, res) => {
  const st = await col('mapoauth').findOneAndDelete({ _id: String(req.query.state || ''), provider: 'google' });
  const fail = (error) => {
    const q = new URLSearchParams({ error });
    res.redirect(st?.client === 'app' ? `${APP_RETURN}?${q}` : `${originOf(req)}/map?google=0&${q}`);
  };
  if (!st) return fail('This sign-in link expired — please try again.');
  if (req.query.error || !req.query.code) return fail('Google sign-in was cancelled.');
  let g;
  try {
    g = await whoIs(String(req.query.code), st.redirectUri);
  } catch (e) {
    await log('warn', `Google sign-in: ${e.message}`);
    return fail('Could not sign in with Google right now — please try again.');
  }
  const { user, error, created } = await userFor(g, st.client);
  if (error) return fail(error);
  if (st.client === 'app') {
    const code = crypto.randomBytes(24).toString('base64url');
    await col('authtokens').insertOne({ _id: `google:${sha(code)}`, userId: user._id, kind: 'googleapp', expiresAt: new Date(Date.now() + CODE_MS) });
    return res.redirect(`${APP_RETURN}?${new URLSearchParams({ code, ...(created ? { new: '1' } : {}) })}`);
  }
  await startSession(req, res, user);
  res.redirect(`${originOf(req)}/map?google=1${created ? '&new=1' : ''}`);
}));

// the app trades the one-time code for its login (the cookie it keeps, as after /auth/login)
googleRoutes.post('/auth/google/app', sameOrigin, ah(async (req, res) => {
  const t = await col('authtokens').findOneAndDelete({ _id: `google:${sha(req.body?.code || '')}`, kind: 'googleapp', expiresAt: { $gt: new Date() } });
  const user = t && (await col('users').findOne({ _id: t.userId, disabled: { $ne: true } }));
  if (!user) return res.status(400).json({ error: 'This sign-in expired — please try again.' });
  await startSession(req, res, user);
  return { ok: true };
}));
