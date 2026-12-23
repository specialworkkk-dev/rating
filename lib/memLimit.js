// A light abuse guard that costs NO database work: counters kept in this server instance's memory.
//
// Use it only where the busiest endpoints just need to stop a runaway script from hammering them (counting a scan,
// reading the cached Nearby list). One person's requests mostly land on the same warm instance, so the limit holds in
// practice; a script that spreads over many instances is only slowed down, not stopped, which is fine for these.
// Anything that protects ratings, logins or money keeps the shared limiter in lib/rateLimit.js (stored in MongoDB).
const hits = new Map(); // key -> { count, resetAt }
let swept = 0;

export function memLimit(key, { limit, windowMs }) {
  const now = Date.now();
  if (now - swept > 60_000 || hits.size > 20_000) {
    swept = now;
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    if (hits.size > 20_000) hits.clear(); // a flood of different keys must never grow memory without end
  }
  let h = hits.get(key);
  if (!h || h.resetAt <= now) {
    h = { count: 0, resetAt: now + windowMs };
    hits.set(key, h);
  }
  h.count += 1;
  return { ok: h.count <= limit, retryAfter: Math.max(1, Math.ceil((h.resetAt - now) / 1000)) };
}
