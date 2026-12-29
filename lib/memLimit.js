// A light abuse guard that costs NO database work: counters kept in this server instance's memory.
//
// Use it only where the busiest endpoints just need to stop a runaway script from hammering them (counting a scan,
// reading the cached Nearby list). One person's requests mostly land on the same warm instance, so the limit holds in
// practice; a script that spreads over many instances is only slowed down, not stopped, which is fine for these.
// Anything that protects ratings, logins or money keeps the shared limiter in lib/rateLimit.js (stored in MongoDB).
//
// `bucket`: counters that can have very many keys (one per phone, one per product) are kept apart, so a flood of them can never
// push out the counters of something else.
const MAX_KEYS = 20_000;
const buckets = new Map(); // name -> { hits: Map(key -> { count, resetAt }), swept }

export function memLimit(key, { limit, windowMs, bucket = "" }) {
  const now = Date.now();
  let b = buckets.get(bucket);
  if (!b) buckets.set(bucket, (b = { hits: new Map(), swept: now }));
  const { hits } = b;
  if (now - b.swept > 60_000 || hits.size > MAX_KEYS) {
    b.swept = now;
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    // A flood of different keys must never grow memory without end: the ones that started longest ago make room.
    if (hits.size > MAX_KEYS) for (const k of hits.keys()) { hits.delete(k); if (hits.size <= MAX_KEYS * 0.8) break; }
  }
  let h = hits.get(key);
  if (!h || h.resetAt <= now) {
    h = { count: 0, resetAt: now + windowMs };
    hits.delete(key); // a new window goes to the end of the line
    hits.set(key, h);
  }
  h.count += 1;
  return { ok: h.count <= limit, retryAfter: Math.max(1, Math.ceil((h.resetAt - now) / 1000)) };
}
