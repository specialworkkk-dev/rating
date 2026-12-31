// A small Redis client over HTTPS (Upstash REST), so no server keeps a connection open. Used only by the queues (lib/countQueue.js), and everything
// that uses it can do without: when Redis is missing or doesn't answer, counts are saved in the database at once, as before.
const TIMEOUT_MS = 1500; // a customer's phone waits for this at most once: after a failure Redis is left alone for a while
const REST_MS = 10_000;
let restUntil = 0;

const address = () => (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "").trim().replace(/\/+$/, "");
const token = () => (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "").trim();

export const redisReady = () => Boolean(/^https?:\/\//.test(address()) && token());
/** Is it set up, and did it answer lately? */
export const redisUp = () => redisReady() && Date.now() >= restUntil;

/** Several commands in one request: [["RPUSH", key, value], ...]. Returns their results in order; throws when any failed. */
export async function redis(commands, { timeoutMs = TIMEOUT_MS } = {}) {
  if (!redisReady()) throw new Error("Redis is not set up");
  let rows;
  try {
    const res = await fetch(`${address()}/pipeline`, { method: "POST", headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" }, body: JSON.stringify(commands), cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`Redis answered ${res.status}`);
    rows = await res.json();
    if (!Array.isArray(rows)) throw new Error("Redis gave no answer");
  } catch (err) {
    restUntil = Date.now() + REST_MS;
    throw err;
  }
  const failed = rows.find((r) => r?.error);
  if (failed) {
    restUntil = Date.now() + REST_MS; // e.g. full, or the month's allowance is used up
    throw new Error(`Redis: ${String(failed.error).slice(0, 120)}`);
  }
  return rows.map((r) => r.result);
}

/** For the admin: does it answer now? { ok, ms } or { ok: false, reason }. */
export async function redisCheck() {
  if (!redisReady()) return { ok: false, reason: "keys" };
  const from = Date.now();
  try {
    await redis([["PING"]], { timeoutMs: 4000 });
    restUntil = 0;
    return { ok: true, ms: Date.now() - from };
  } catch (err) {
    return { ok: false, reason: String(err?.message || err).slice(0, 150) };
  }
}
