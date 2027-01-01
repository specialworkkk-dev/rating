import { followShopMove } from "@/lib/boost";
import { connectDB } from "@/lib/db";
import { shopFromLink } from "@/lib/dealsAccess";
import { cleanLocation, distanceKm } from "@/lib/dealsCore";
import { bad, readJson } from "@/lib/http";
import { getOpts } from "@/lib/nearbyOpts";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { MOVED_KM } from "@/lib/todayCore";
import Shop from "@/models/Shop";

/**
 * "I am here today" (lari wala only, while the admin has it on): the shop's pin moves to where the owner stands now, and customers see when that
 * was for the rest of the day. The area and address stay as they were written. Body: { lat, lng }. At a new place
 * the saved place is marked (areaCheck) until the owner has said whether the area name is still right: the question is then there again when the
 * answer to this was lost or the page was left.
 */
export async function PUT(req) {
  const { shop, error } = await shopFromLink();
  if (error) return error;
  if (!(await getOpts({ fresh: true })).lariHere) return bad("Not available", 403);
  const rl = await rateLimit(`dealhere:${shop._id}`, { limit: 30, windowMs: HOUR });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const { lat, lng } = await readJson(req);
  const was = shop.dealsLocation;
  if (!Number.isFinite(was?.lat) || !Number.isFinite(was?.lng) || !was.area) return bad("Set your shop location first, so customers nearby can find you");
  if (typeof lat !== "number" || typeof lng !== "number") return bad("The location doesn’t look like it is in India");
  const c = cleanLocation({ lat, lng, area: was.area, address: was.address });
  if (c.error) return bad(c.error);
  await connectDB();
  const hereAt = new Date();
  const movedKm = distanceKm(was, c.data);
  const areaCheck = movedKm >= MOVED_KM || Boolean(was.areaCheck);
  // Only the place and the time are written: an area name saved at this very moment on another phone stays.
  await Shop.updateOne({ _id: shop._id }, { $set: { "dealsLocation.lat": c.data.lat, "dealsLocation.lng": c.data.lng, "dealsLocation.hereAt": hereAt, ...(areaCheck ? { "dealsLocation.areaCheck": true } : {}) } });
  // The kept lists are not thrown away here: thousands of laris tap in the same morning hour, and each list is made again within seconds anyway (bodyMemoMs).
  await followShopMove(shop._id, c.data).catch((err) => console.error("[boost] move sync failed:", err?.message)); // an area boost moves with the shop
  return Response.json({ ok: true, location: { ...c.data, hereAt: hereAt.toISOString(), ...(areaCheck ? { areaCheck } : {}) }, movedKm: Math.round(movedKm * 100) / 100 });
}
