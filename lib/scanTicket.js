// The "cinema ticket" for the rating page. When a customer opens a shop's rating page the server hands
// out a ticket; the rating must bring it back. A ticket is signed (so it can't be invented), belongs to
// one shop, and is only good once (the rating route records the used ones) and only after a short wait
// and before it goes stale. A rating WITHOUT a good ticket is still saved and shown to the owner; it just
// doesn't count toward the RBT burn. Plain functions with the secret passed in, so tests can use them.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const TICKET_MIN_AGE_MS = 2_000; // a person needs a moment to read and tap; a script doesn't
export const TICKET_MAX_AGE_MS = 6 * 60 * 60 * 1000; // an open tab left for hours is stale
const SHAPE = /^([0-9a-z]{6,12})\.([A-Za-z0-9_-]{12})\.([A-Za-z0-9_-]{22})$/;

const sign = (secret, shopId, issued, nonce) =>
  createHmac("sha256", `scan-ticket|${secret}`).update(`${shopId}.${issued}.${nonce}`).digest("base64url").slice(0, 22);

/** A new ticket for a shop, or null when there is no secret to sign with. */
export function issueTicket(secret, shopId, now = Date.now()) {
  if (!secret || !shopId) return null;
  const issued = Math.floor(now).toString(36);
  const nonce = randomBytes(9).toString("base64url");
  return `${issued}.${nonce}.${sign(secret, String(shopId), issued, nonce)}`;
}

/**
 * Is this a genuine, fresh ticket for this shop?
 * @returns {{ ok: true, id: string } | { ok: false, reason: "missing" | "bad" | "tooFast" | "stale" }}
 * `id` is what the rating route records so the ticket can't be used a second time.
 */
export function checkTicket(secret, token, shopId, now = Date.now()) {
  if (!secret || !shopId || typeof token !== "string" || !token) return { ok: false, reason: "missing" };
  const m = SHAPE.exec(token);
  if (!m) return { ok: false, reason: "bad" };
  const [, issued, nonce, sig] = m;
  const want = Buffer.from(sign(secret, String(shopId), issued, nonce));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return { ok: false, reason: "bad" };
  const at = parseInt(issued, 36);
  if (!Number.isFinite(at)) return { ok: false, reason: "bad" };
  const age = now - at;
  if (age < TICKET_MIN_AGE_MS) return { ok: false, reason: "tooFast" };
  if (age > TICKET_MAX_AGE_MS) return { ok: false, reason: "stale" };
  return { ok: true, id: `${issued}.${nonce}` };
}
