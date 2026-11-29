// Talks to the server. The login is an httpOnly session cookie, sent automatically with every request.
export class AuthError extends Error {}

/** JSON gzipped in the browser — a big workbook goes up ~10x smaller (the server unpacks it). */
async function gzipJson(value) {
  const stream = new Blob([JSON.stringify(value)]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Response(stream).blob();
}

// a request that hangs ends with a clear message instead of an endless skeleton: 60 s for reading, 5 min for
// saving / uploading (a big workbook or link file can take a while)
const READ_TIMEOUT = 60e3;
const SLOW_READ = /^\/sheets\/|export|\.xlsx|\.csv/; // a big sheet or an export may take minutes
const WRITE_TIMEOUT = 5 * 60e3;
export class TimeoutError extends Error {}

async function call(path, { method = 'GET', body, gzip = false, timeout } = {}) {
  const zipped = gzip && body !== undefined && typeof CompressionStream === 'function';
  const headers = body !== undefined ? { 'content-type': 'application/json', ...(zipped ? { 'content-encoding': 'gzip' } : {}) } : undefined;
  const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = ctrl && setTimeout(() => ctrl.abort(), timeout || (method !== 'GET' || SLOW_READ.test(path) ? WRITE_TIMEOUT : READ_TIMEOUT));
  try {
    return await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      headers,
      body: body === undefined ? undefined : zipped ? await gzipJson(body) : JSON.stringify(body),
      signal: ctrl?.signal,
    });
  } catch (e) {
    if (e?.name === 'AbortError') throw new TimeoutError('The server is taking too long — please try again.');
    throw new Error('No connection to the server — check the internet and try again.');
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function request(path, opts) {
  const r = await call(path, opts);
  if (r.status === 401 && !path.startsWith('/auth/')) {
    window.dispatchEvent(new Event('fblf:logout'));
    throw new AuthError('Please log in again');
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
}

// the same page asked twice at the same moment (two cards, a re-render) → one request, both get the answer
const inFlight = new Map();
export function api(path, opts) {
  if (opts?.method && opts.method !== 'GET') return request(path, opts);
  const hit = inFlight.get(path);
  if (hit) return hit;
  const p = request(path, opts).finally(() => inFlight.delete(path));
  inFlight.set(path, p);
  return p;
}

/** Download a file from the API and save it with this name. */
export async function download(path, filename) {
  const r = await call(path, { timeout: 15 * 60e3 }); // a big export can take minutes
  if (r.status === 401) window.dispatchEvent(new Event('fblf:logout'));
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Download failed');
  const blob = await r.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** A search was queued: wake the extension on this PC so it starts now (extension/content/dashboard.js). */
export const kickExtension = () => {
  try {
    window.postMessage({ __fblf: true, type: 'kick' }, window.location.origin);
  } catch {
    /* no extension here — it picks the search up within 30 s */
  }
};
/** The extension version listening on this page, or '' (set by extension/content/dashboard.js). */
export const extensionHere = () => document.documentElement.dataset.fblfExtension || '';

export const qs =(o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null)).toString();
