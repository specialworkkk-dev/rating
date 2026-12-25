// A very short in-memory copy of an already-built answer (the JSON text), shared by everyone asking for the same thing on this server.
// Many people open the same area at the same time: this builds it once per few seconds (and only once while it is being built)
// instead of reading the cache, parsing and filtering it again for every single request.
const store = new Map(); // key -> { text, exp } | { pending, exp }
const MAX = 300;

/** `build()` returns the object to send. The result is kept for `ttlMs`. Failures are never kept. */
export async function memoBody(key, ttlMs, build) {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.exp > now) return hit.text ?? hit.pending;
  const pending = build().then((v) => JSON.stringify(v));
  store.set(key, { pending, exp: now + 2000 }); // while building, others wait for the same answer
  try {
    const text = await pending;
    if (store.size >= MAX) for (const k of store.keys()) { store.delete(k); if (store.size < MAX * 0.8) break; }
    store.set(key, { text, exp: Date.now() + ttlMs });
    return text;
  } catch (e) {
    if (store.get(key)?.pending === pending) store.delete(key); // only our own failed build, never a newer entry
    throw e;
  }
}

/** Forget every kept answer (an owner or admin change must show at once, not after the few seconds). */
export const clearBodyMemo = () => store.clear();
