import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { dummyHash, setAccessCookie, validSlug } from "@/lib/dealsAccess";
import { clearFails, failKeyFromRequest, helpPhoneOf, readFails, recordFail } from "@/lib/dealsLockout";
import { helpWanted } from "@/lib/dealsLockoutCore";
import { bad, readJson } from "@/lib/http";
import { getClientIp, hashIp, ipGroup, MINUTE, HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

/** What the sign-in box needs after a wrong try: how long it is locked, and (from the 5th wrong try) the admin's help number. */
async function failBody(error, status, { wait, fails }, shopId) {
  const showHelp = helpWanted(fails);
  const help = showHelp && shopId ? await helpPhoneOf(shopId) : "";
  return Response.json({ error, wait, showHelp, help }, { status, headers: wait ? { "Retry-After": String(wait) } : undefined });
}

/** The owner of a shop with a "products only" link types the password the admin set. Body: { slug, password }. */
export async function POST(req) {
  const body = await readJson(req);
  const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : body.slug;
  // Phone keyboards often add a space after a word, so spaces at either end are ignored (the admin's password is trimmed the same way).
  const password = typeof body.password === "string" ? body.password.trim() : body.password;
  if (!validSlug(slug) || typeof password !== "string" || !password || Buffer.byteLength(password) > 72) return bad("Wrong password", 401);

  // After 5 wrong passwords the box is locked for 30 seconds (and the admin's help number is shown). Looked at first and never
  // counted, so waiting out the lock costs nothing. This is the same count the page shows when it is opened again.
  const key = failKeyFromRequest(req, slug);
  const state = await readFails(key);
  await connectDB();
  const shop = await Shop.findOne({ slug }).select("_id").lean();
  if (state.wait > 0) return failBody("Locked", 429, state, shop?._id);

  // Two more limits, both closed when the limiter can't count: per network and shop (30 tries / 15 min, which is about six
  // rounds of the 30-second lock), and per shop from anywhere (200 tries / hour). Each try is counted BEFORE the slow password
  // check, so tries sent at the same moment can't slip past the count.
  const rl = await rateLimit(`dlogin:${hashIp(ipGroup(getClientIp(req)))}:${slug}`, { limit: 30, windowMs: 15 * MINUTE, failClosed: true });
  if (!rl.ok) return tooMany(rl.retryAfter, "Too many tries. Please wait a few minutes and try again.");
  const wide = await rateLimit(`dlogin-shop:${slug}`, { limit: 200, windowMs: HOUR, failClosed: true });
  if (!wide.ok) return tooMany(wide.retryAfter, "Too many tries. Please wait a few minutes and try again.");

  const access = shop ? await DealsAccess.findById(shop._id).lean() : null;
  const usable = Boolean(access?.on && access.hash);
  const ok = await bcrypt.compare(password, usable ? access.hash : dummyHash());
  if (!usable || !ok) {
    const next = await recordFail(key);
    return failBody("Wrong password", next.wait > 0 ? 429 : 401, next, usable ? shop._id : null);
  }
  await clearFails(key); // right password: the help number goes away until it is forgotten again
  await setAccessCookie(slug, String(shop._id), access.ver || 0);
  return Response.json({ ok: true });
}
