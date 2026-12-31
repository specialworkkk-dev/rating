import { timingSafeEqual } from "node:crypto";

/** True when the request carries "Authorization: Bearer <CRON_SECRET>" (Vercel Cron and our outside scheduler both send it). Never true without a secret. */
export function cronAuthorized(req) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const got = Buffer.from(req.headers.get("authorization") || "");
  const want = Buffer.from(`Bearer ${secret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** The app's own address as the scheduler called it, to start workers on (they are called with the same secret, so only ever after cronAuthorized). */
export const ownAddress = (req) => new URL(req.url).origin;
