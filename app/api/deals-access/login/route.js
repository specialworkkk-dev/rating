import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { dummyHash, setAccessCookie, validSlug } from "@/lib/dealsAccess";
import { bad, readJson } from "@/lib/http";
import { getClientIp, hashIp, ipGroup, MINUTE, HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

/** The owner of a shop with a "products only" link types the password the admin set. Body: { slug, password }. */
export async function POST(req) {
  const body = await readJson(req);
  const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : body.slug;
  // Phone keyboards often add a space after a word, so spaces at either end are ignored (the admin's password is trimmed the same way).
  const password = typeof body.password === "string" ? body.password.trim() : body.password;
  if (!validSlug(slug) || typeof password !== "string" || !password || Buffer.byteLength(password) > 72) return bad("Wrong password", 401);

  // Two limits, both closed when the limiter can't count: per network and shop (10 tries / 15 min), and per shop from
  // anywhere (200 tries / hour). Each try is counted BEFORE the slow password check, so tries sent at the same
  // moment can't slip past the count. The shop-wide number is high enough that someone else's wrong guesses can't
  // realistically keep the real owner out.
  const rl = await rateLimit(`dlogin:${hashIp(ipGroup(getClientIp(req)))}:${slug}`, { limit: 10, windowMs: 15 * MINUTE, failClosed: true });
  if (!rl.ok) return tooMany(rl.retryAfter, "Too many tries. Please wait a few minutes and try again.");
  const wide = await rateLimit(`dlogin-shop:${slug}`, { limit: 200, windowMs: HOUR, failClosed: true });
  if (!wide.ok) return tooMany(wide.retryAfter, "Too many tries. Please wait a few minutes and try again.");

  await connectDB();
  const shop = await Shop.findOne({ slug }).select("_id").lean();
  const access = shop ? await DealsAccess.findById(shop._id).lean() : null;
  const usable = Boolean(access?.on && access.hash);
  const ok = await bcrypt.compare(password, usable ? access.hash : dummyHash());
  if (!usable || !ok) return bad("Wrong password", 401);
  await setAccessCookie(slug, String(shop._id), access.ver || 0);
  return Response.json({ ok: true });
}
