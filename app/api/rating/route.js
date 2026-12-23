import { cookies } from "next/headers";
import { after } from "next/server";
import { connectDB } from "@/lib/db";
import { rememberDevice, resolveDeviceId } from "@/lib/deviceId";
import { bad, readJson } from "@/lib/http";
import { firstExceeded, getClientIp, hashIp, ipGroup, HOUR, MINUTE, tooMany } from "@/lib/rateLimit";
import { googleReviewUrl, HAPPY_MIN_STARS, isShopActive } from "@/lib/shop";
import { bumpPeriods, bumpTotals, moodOf } from "@/lib/totals";
import { isOwnerOfShop } from "@/lib/viewer";
import { checkTicket } from "@/lib/scanTicket";
import { ticketSecret } from "@/lib/ticketSecret";
import Rating from "@/models/Rating";
import TicketUse from "@/models/TicketUse";
import Shop from "@/models/Shop";

/**
 * One rating per device per shop. Rating again updates that same rating
 * (like editing a Google review) instead of adding a second one.
 */
async function upsertRating({ shop, deviceId, stars, source, ipHash, userAgent, verified }) {
  const now = new Date();
  const run = () =>
    Rating.findOneAndUpdate(
      { shopId: shop._id, deviceId },
      {
        $set: { stars, ipHash, userAgent, updatedAt: now },
        $setOnInsert: { source, createdAt: now, clickedGoogle: false, verified },
      },
      { upsert: true, returnDocument: "before", includeResultMetadata: true, lean: true }
    );

  let res;
  try {
    res = await run();
  } catch (err) {
    if (err?.code !== 11000) throw err;
    res = await run(); // two taps at the same instant: the retry becomes an update
  }

  const before = res.value;
  const ratingId = before ? before._id : res.lastErrorObject?.upserted;
  return {
    ratingId: String(ratingId),
    previousStars: before ? before.stars : null,
    createdAt: before ? before.createdAt : now,
  };
}

/**
 * Does this rating come with a genuine, fresh, unused scan ticket? A ticket is used up the moment it is
 * checked. This NEVER blocks a rating: any problem simply means "not verified" (it is saved and shown to the
 * owner as always; it just can't count toward the RBT burn once the ticket rule is on).
 */
async function ticketVerified(ticket, shopId) {
  try {
    const chk = checkTicket(ticketSecret(), ticket, String(shopId));
    if (!chk.ok) return false;
    await TicketUse.create({ _id: chk.id, expiresAt: new Date(Date.now() + 7 * 60 * 60 * 1000) });
    return true;
  } catch (err) {
    if (err?.code !== 11000) console.error("[ticket] check failed", String(err?.message || err).slice(0, 120)); // 11000 = already used
    return false;
  }
}

export async function POST(req) {
  const body = await readJson(req);
  const n = Number(body.stars);
  if (typeof body.slug !== "string" || !body.slug) return bad("slug is required");
  if (!Number.isInteger(n) || n < 1 || n > 5) return bad("stars must be 1–5");

  await connectDB();
  const shop = await Shop.findOne({ slug: body.slug.toLowerCase() }).select("_id status trialEndsAt paidUntil googlePlaceId").lean(); // only what is used: shop documents are big
  if (!shop) return bad("Shop not found", 404);
  if (!isShopActive(shop)) return bad("This shop's rating page is paused", 403);

  // The owner may not rate their own shop (Google removes self-reviews).
  if (await isOwnerOfShop(shop._id)) {
    return Response.json(
      { error: "You’re logged in as the owner, so you can’t rate your own shop.", code: "own_shop" },
      { status: 403 }
    );
  }

  const jar = await cookies();
  const deviceId = resolveDeviceId(jar, body.deviceId);
  const ipHash = hashIp(ipGroup(getClientIp(req)));

  // Limits are generous per network because a whole café can share one WiFi.
  const blocked = await firstExceeded([
    [`rating:dev:${shop._id}:${deviceId}`, { limit: 10, windowMs: 10 * MINUTE }],
    [`rating:shopnet:${shop._id}:${ipHash}`, { limit: 40, windowMs: HOUR }],
    [`rating:net:${ipHash}`, { limit: 60, windowMs: 10 * MINUTE }],
  ]);
  if (blocked) return tooMany(blocked.retryAfter);

  const verified = await ticketVerified(body.ticket, shop._id);
  const { ratingId, previousStars, createdAt } = await upsertRating({
    shop,
    verified,
    deviceId,
    stars: n,
    source: body.source === "nfc" ? "nfc" : "qr",
    ipHash,
    userAgent: (req.headers.get("user-agent") || "").slice(0, 300),
  });
  rememberDevice(jar, deviceId);

  // Keep the shop's all-time totals in step: a new rating adds one; a changed
  // rating moves one count from the old star level to the new one.
  // Done right after the answer is sent, all together, so the customer doesn't wait for it.
  let bump = null;
  if (previousStars === null) {
    bump = () => [bumpTotals(shop._id, { ratings: 1, [`stars.${n}`]: 1 }), bumpPeriods(shop._id, createdAt, { [moodOf(n)]: 1, stars: n })];
  } else if (previousStars !== n) {
    // The rating stays in the day/month it was first given; its stars (and
    // maybe its mood) change there.
    const inc = { stars: n - previousStars };
    if (moodOf(previousStars) !== moodOf(n)) Object.assign(inc, { [moodOf(previousStars)]: -1, [moodOf(n)]: 1 });
    bump = () => [bumpTotals(shop._id, { [`stars.${previousStars}`]: -1, [`stars.${n}`]: 1 }), bumpPeriods(shop._id, createdAt, inc)];
  }
  if (bump) after(() => Promise.all(bump()).catch((e) => console.error("[rating] totals failed", String(e?.message || e).slice(0, 120))));

  return Response.json({
    ratingId,
    deviceId,
    updated: previousStars !== null,
    previousStars,
    next: n >= HAPPY_MIN_STARS ? "google" : "feedback",
    // Always returned, including for unhappy customers: no review gating.
    googleReviewUrl: googleReviewUrl(shop.googlePlaceId),
  });
}
