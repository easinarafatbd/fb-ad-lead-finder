// A tiny in-process cache: the same answer for `ttlMs`, and one computation for callers asking at the same moment
// ("single-flight" — ten open tabs asking for the same numbers cost the database one query, not ten).
// Each web process has its own copy; that is fine for numbers that may be a few seconds old.
const store = new Map(); // key → { at, value } | { promise }
const MAX_KEYS = 20000;

export async function memo(key, ttlMs, fn) {
  const hit = store.get(key);
  if (hit?.promise) return hit.promise;
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  const promise = Promise.resolve()
    .then(fn)
    .then((value) => {
      store.set(key, { at: Date.now(), value });
      return value;
    })
    .catch((e) => {
      store.delete(key);
      throw e;
    });
  if (store.size > MAX_KEYS) store.clear();
  store.set(key, { promise, at: hit?.at || 0, value: hit?.value });
  return promise;
}

/** Forget cached answers whose key starts with this (e.g. after the account changed something). */
export function forget(prefix) {
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}
