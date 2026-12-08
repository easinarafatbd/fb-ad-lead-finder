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
/** A rounded count for free accounts ("38K+", "920+"): the picture, not the data. Plans see the exact numbers. */
export function about(n) {
  const v = Number(n) || 0;
  if (v >= 1e6) return `${Math.floor(v / 1e5) / 10}M+`;
  if (v >= 1e4) return `${Math.floor(v / 1e3)}K+`;
  if (v >= 1e3) return `${Math.floor(v / 100) / 10}K+`;
  if (v >= 100) return `${Math.floor(v / 10) * 10}+`;
  return String(v);
}

/** One colour per category (the last one, "Other", is grey) — the same rule as the admin map. */
// One meaning per colour: a dot's colour is its category's family (8 families + Other), shown in the map's legend.
export const FAMILIES = [
  { key: 'fashion', label: 'Fashion', color: '#7C6CF6', re: /cloth|apparel|fashion|boutique|wear|shoe|footwear|jewel|saree|bag|baby|kids|children/i },
  { key: 'beauty', label: 'Beauty & care', color: '#E86FA8', re: /beauty|cosmetic|skin|salon|spa\b|hair|personal care|makeup/i },
  { key: 'food', label: 'Food & grocery', color: '#F29A4A', re: /food|restaurant|grocer|cafe|bakery|kitchen|cater|snack|sweet|meat|fish|organic/i },
  { key: 'health', label: 'Health & medical', color: '#2FBF93', re: /medical|health|hospital|clinic|doctor|pharma|dental|diagnos|fitness|gym/i },
  { key: 'education', label: 'Education', color: '#3B6EF5', re: /educat|school|college|universit|coaching|tutor|academy|training|course|book|library/i },
  { key: 'electronics', label: 'Electronics', color: '#22A6C9', re: /electron|phone|mobile|gadget|computer|laptop|camera/i },
  { key: 'home', label: 'Home & decor', color: '#B7895B', re: /home|decor|furniture|interior/i },
  { key: 'services', label: 'Services', color: '#5B6478', re: /software|information technology|\bit\b|travel|agency|consult|business service|marketing|real estate|lawyer|legal|logistic|courier/i },
  { key: 'other', label: 'Other', color: '#C9CED8', re: null },
];
export const OTHER_FAMILY = FAMILIES.length - 1;
/** The family (index into FAMILIES) of a category name; "Health/beauty" is beauty, broad shop labels are Other. */
export function familyOf(name) {
  const s = String(name || '');
  if (/^(other|product\/service|shopping & retail|shopping service|e-commerce website|local business|entrepreneur|digital creator|public figure)$/i.test(s)) return OTHER_FAMILY;
  const k = FAMILIES.findIndex((f) => f.re && f.re.test(s));
  return k < 0 ? OTHER_FAMILY : k;
}
/** Each category's colour = its family's colour (categories: the names from the server, in their order). */
export const categoryColors = (categories) => categories.map((c) => FAMILIES[familyOf(c)].color);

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
