// "Continue with Google": the server's Google sign-in opens in a Chrome tab (Google doesn't allow it inside an app's
// own web view), and comes back to bdadmap://google?code=… — a one-time code the app trades for its login.
// The same link can also open the app's /google screen, so a code is traded once, whoever gets it first.
import * as WebBrowser from 'expo-web-browser';
import { api, BASE } from './api';

const RETURN = 'bdadmap://google';
const done = new Map(); // code → the trade in progress

export const queryOf = (u) =>
  Object.fromEntries(
    String(u.split('?')[1] || '')
      .split('#')[0]
      .split('&')
      .filter(Boolean)
      .map((kv) => kv.split('=').map((x) => decodeURIComponent(x.replace(/\+/g, ' ')))),
  );

/** Trades the code from Google's return for the login (the session cookie, kept by api()). */
export function finishGoogle({ code, error }) {
  if (error) return Promise.reject(new Error(error));
  if (!code) return Promise.reject(new Error('Google sign-in did not work — please try again.'));
  if (!done.has(code)) done.set(code, api('/auth/google/app', { method: 'POST', body: { code } }));
  return done.get(code);
}

/** Opens Google; resolves true when logged in, false when the person closed it. */
export async function signInWithGoogle() {
  const res = await WebBrowser.openAuthSessionAsync(`${BASE}/api/map/google?client=app`, RETURN);
  if (res.type !== 'success' || !res.url) return false;
  await finishGoogle(queryOf(res.url));
  return true;
}
