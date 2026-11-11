// Small helpers for the map site.

export async function api(path, opts = {}) {
  const res = await fetch(`/api${path}`, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'content-type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error || `Error ${res.status}`), { status: res.status, verify: json.verify });
  return json;
}

const fmt = new Intl.NumberFormat('en-US');
const fmtCompact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
/** 53129 → "53,129" */
export const num = (n) => fmt.format(Math.round(Number(n) || 0));
/** 53129 → "53.1K" */
export const compact = (n) => fmtCompact.format(Math.round(Number(n) || 0));
export function ago(iso) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 48 * 60) return `${Math.round(min / 60)} h ago`;
  return `${Math.round(min / 1440)} days ago`;
}
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

/** One colour per category (the last one, "Other", is grey) — the same rule as the admin map. */
export function categoryColors(n) {
  return Array.from({ length: n }, (_, i) => {
    if (i === n - 1) return '#9491aa';
    const h = (i * 137.508 + 250) % 360;
    return `hsl(${h.toFixed(0)} 72% 58%)`;
  });
}

export const cn = (...a) => a.filter(Boolean).join(' ');

/** An event for our own analytics (Umami, served from this site) — nothing personal goes in `data`. */
export function track(name, data) {
  try {
    window.umami?.track(name, data);
  } catch {
    /* analytics must never break the page */
  }
}
/** A signed-in user's action: to our analytics and to their activity list (Admin → Map users). Never throws. */
export function logEvent(type, data = {}) {
  track(type, data);
  api('/map/event', { method: 'POST', body: { type, data } }).catch(() => {});
}

/** Where this visitor first came from (utm_* link, the site before ours, the first page) — kept for the sign-up. */
export function firstTouch() {
  const KEY = 'bdmap:first';
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved) return saved;
  } catch {
    /* storage blocked: work it out from this visit */
  }
  const u = new URLSearchParams(window.location.search);
  const ref = document.referrer && !document.referrer.startsWith(window.location.origin) ? document.referrer : '';
  const t = { utm: { source: u.get('utm_source') || '', medium: u.get('utm_medium') || '', campaign: u.get('utm_campaign') || '' }, referrer: ref.slice(0, 200), landing: window.location.pathname.slice(0, 200) };
  try {
    localStorage.setItem(KEY, JSON.stringify(t));
  } catch {
    /* fine */
  }
  return t;
}
// the district slug (the same rule as the server's card.js distSlug)
export const distSlug = (en) => String(en).toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
