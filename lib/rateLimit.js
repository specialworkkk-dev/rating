import { createHmac } from "node:crypto";
import { connectDB } from "@/lib/db";
import { ipGroup } from "@/lib/ipGroup";
import RateLimit from "@/models/RateLimit";

export { ipGroup };

// Rate limits are stored in MongoDB so they hold across every serverless
// instance (an in-memory counter only sees one instance's traffic).

export function getClientIp(req) {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "unknown";
}

/**
 * A keyed hash of the IP. The raw IP is never stored; the hash still lets us
 * group "many ratings from the same network".
 */
export function hashIp(ip) {
  const secret = process.env.IP_HASH_SECRET || process.env.AUTH_SECRET || "dev-secret";
  return createHmac("sha256", secret).update(String(ip)).digest("base64url").slice(0, 22);
}

/**
 * Fixed-window counter.
 * @returns {Promise<{ ok: boolean, retryAfter: number }>} retryAfter in seconds
 */
export async function rateLimit(key, { limit, windowMs, failClosed = false }) {
  const now = Date.now();
  const windowStart = Math.floor(now / windowMs) * windowMs;
  const retryAfter = Math.ceil((windowStart + windowMs - now) / 1000);
  const id = `${key}:${windowStart}`;

  try {
    await connectDB();
    let doc;
    try {
      doc = await RateLimit.findOneAndUpdate(
        { _id: id },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowStart + windowMs) } },
        { upsert: true, returnDocument: "after", lean: true }
      );
    } catch (err) {
      if (err?.code !== 11000) throw err;
      // Two requests created the window at the same moment; the retry increments it.
      doc = await RateLimit.findOneAndUpdate({ _id: id }, { $inc: { count: 1 } }, { returnDocument: "after", lean: true });
    }
    return { ok: doc.count <= limit, retryAfter };
  } catch (err) {
    // Never block real customers because the limiter itself failed (security limits, like login, say failClosed).
    console.error("[rateLimit] failed", failClosed ? "(blocking)" : "(allowing request)", err?.message);
    return failClosed ? { ok: false, retryAfter: 60 } : { ok: true, retryAfter: 0 };
  }
}

/**
 * Is this key still under its limit? Reads the counter WITHOUT adding to it (pair with rateLimit() to count).
 * Used where only failures should count, e.g. wrong passwords.
 */
export async function underLimit(key, { limit, windowMs, failClosed = false }) {
  const now = Date.now();
  const windowStart = Math.floor(now / windowMs) * windowMs;
  try {
    await connectDB();
    const doc = await RateLimit.findById(`${key}:${windowStart}`).select("count").lean();
    return (doc?.count || 0) < limit;
  } catch (err) {
    console.error("[rateLimit] read failed", failClosed ? "(blocking)" : "(allowing request)", err?.message);
    return !failClosed;
  }
}

/** Take one count back (what it was counted for did not happen after all). Never throws. */
export async function uncount(key, { windowMs }) {
  const windowStart = Math.floor(Date.now() / windowMs) * windowMs;
  await RateLimit.updateOne({ _id: `${key}:${windowStart}`, count: { $gt: 0 } }, { $inc: { count: -1 } }).catch(() => {});
}

/** Run several limits; returns the first one that is exceeded, or null. */
export async function firstExceeded(checks) {
  const results = await Promise.all(checks.map(([key, opts]) => rateLimit(key, opts)));
  return results.find((r) => !r.ok) || null;
}

export function tooMany(retryAfter, message = "Too many requests. Please try again later.") {
  return Response.json(
    { error: message },
    { status: 429, headers: { "Retry-After": String(retryAfter) } }
  );
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
