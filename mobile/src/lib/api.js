// Talks to the live server (map.specter.monster). The login is the website's session cookie (fblf_sid): the app
// keeps it in the phone's encrypted storage and sends it with every call, so you stay logged in after the app is
// closed or the phone restarts (Android's own cookie store doesn't always survive that).
import * as SecureStore from 'expo-secure-store';

export const BASE = 'https://map.specter.monster';
const KEY = 'bdmap.session';
const COOKIE = 'fblf_sid';

let session = null;
let loaded = null;
const loadSession = () => (loaded ||= SecureStore.getItemAsync(KEY).then((v) => (session = v || null)).catch(() => null));

function rememberCookie(res) {
  const raw = res.headers.get('set-cookie') || '';
  const m = raw.match(new RegExp(`${COOKIE}=([^;,\\s]*)`));
  if (!m) return;
  // an empty value / an expiry in the past = logged out
  const gone = !m[1] || /expires=Thu, 01 Jan 1970/i.test(raw) || /max-age=0/i.test(raw);
  session = gone ? null : m[1];
  (gone ? SecureStore.deleteItemAsync(KEY) : SecureStore.setItemAsync(KEY, session)).catch(() => {});
}

export async function forgetSession() {
  session = null;
  await SecureStore.deleteItemAsync(KEY).catch(() => {});
}

export async function api(path, { method = 'GET', body } = {}) {
  await loadSession();
  let res;
  try {
    res = await fetch(`${BASE}/api${path}`, {
      method,
      credentials: 'include',
      headers: {
        accept: 'application/json',
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(session ? { cookie: `${COOKIE}=${session}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Object.assign(new Error('No internet connection — check your network and try again.'), { status: 0 });
  }
  rememberCookie(res);
  const json = await res.json().catch(() => ({}));
  if (res.status === 401 && session && !path.startsWith('/auth/login')) await forgetSession();
  if (!res.ok) throw Object.assign(new Error(json.error || `Something went wrong (${res.status})`), { status: res.status, verify: json.verify });
  return json;
}

export const url = (path) => `${BASE}${path}`;

const fmt = new Intl.NumberFormat('en-US');
export const num = (n) => fmt.format(Math.round(Number(n) || 0));
export const compact = (n) => {
  const v = Number(n) || 0;
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(v));
};
export const initials = (s) => String(s || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
