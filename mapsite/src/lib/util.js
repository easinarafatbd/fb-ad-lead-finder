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
