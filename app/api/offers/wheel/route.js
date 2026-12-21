import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { getClientIp, hashIp, ipGroup, MINUTE, rateLimit, tooMany } from "@/lib/rateLimit";
import { activeWheelOffer, identify, spinView, spinWheel, wheelLive } from "@/lib/wheel";
import Shop from "@/models/Shop";
import WheelSpin from "@/models/WheelSpin";

// Spin & Win for customers (premium, owner chooses it offer by offer). Free to
// play, nothing to buy, never tied to ratings or reviews.

const noStore = { "Cache-Control": "no-store" };

async function liveShop(slug) {
  if (typeof slug !== "string" || !slug) return null;
  await connectDB();
  const shop = await Shop.findOne({ slug: slug.toLowerCase() }).select("_id name status trialEndsAt paidUntil offersEnabled wheelEnabled").lean();
  return shop && wheelLive(shop) ? shop : null;
}

/** The wheel to show (prizes only, never the stock), or { active: false }. */
export async function GET(req) {
  const shop = await liveShop(new URL(req.url).searchParams.get("slug"));
  const offer = shop && (await activeWheelOffer(shop._id));
  if (!offer) return Response.json({ active: false }, { headers: noStore });
  const left = offer.wheel.prizes.some((p) => p.stock > 0);
  return Response.json(
    { active: true, offerId: String(offer._id), title: offer.text, useDays: offer.wheel.useDays, soldOut: !left, prizes: offer.wheel.prizes.map((p) => ({ id: p.id, label: p.label })) },
    { headers: noStore }
  );
}

/** Body: { slug, endpoint?, phone?, spin: boolean }. Without spin it only returns an earlier result. */
export async function POST(req) {
  const rl = await rateLimit(`wheel:${hashIp(ipGroup(getClientIp(req)))}`, { limit: 30, windowMs: 10 * MINUTE });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const { slug, endpoint, phone, spin } = await readJson(req);
  const shop = await liveShop(slug);
  if (!shop) return bad("Spin & Win isn’t available right now", 404);
  const offer = await activeWheelOffer(shop._id);
  if (!offer) return bad("There’s no wheel to spin right now", 404);
  const me = await identify(shop._id, { endpoint, phone });
  if (!me) return bad("Follow the shop first to unlock your spin", 403);

  if (!spin) {
    const mine = await WheelSpin.findOne({ offerId: offer._id, who: me.who }).lean();
    return Response.json({ result: mine ? spinView(mine, offer.wheel) : null }, { headers: noStore });
  }
  // New spins from one network are capped per offer (a café's Wi-Fi can still serve many people, but a script can't farm prizes).
  const day = await rateLimit(`wheelspin:${hashIp(ipGroup(getClientIp(req)))}:${offer._id}`, { limit: 40, windowMs: 24 * 60 * MINUTE });
  if (!day.ok) return tooMany(day.retryAfter, "Too many spins from this network today. Please try again tomorrow.");
  const r = await spinWheel(offer, me.who);
  if (r.soldOut) return Response.json({ soldOut: true }, { headers: noStore });
  return Response.json({ result: spinView(r.spin, offer.wheel), already: r.already }, { headers: noStore });
}
