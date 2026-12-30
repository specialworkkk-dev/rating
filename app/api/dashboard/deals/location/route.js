import { followShopMove } from "@/lib/boost";
import { clearNearbyLists } from "@/lib/deals";
import { connectDB } from "@/lib/db";
import { cleanLocation } from "@/lib/dealsCore";
import { bad, readJson } from "@/lib/http";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireShopOwner } from "@/lib/dealsAccess";
import Shop from "@/models/Shop";

/** The owner saves where the shop is. Body: { lat, lng, area, address? }. */
export async function PUT(req) {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  const rl = await rateLimit(`dealloc:${user.shopId}`, { limit: 30, windowMs: HOUR });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const c = cleanLocation(await readJson(req));
  if (c.error) return bad(c.error);
  await connectDB();
  const res = await Shop.updateOne({ _id: user.shopId }, { $set: { dealsLocation: c.data } });
  if (!res.matchedCount) return bad("Shop not found", 404);
  clearNearbyLists();
  await followShopMove(user.shopId, c.data).catch((err) => console.error("[boost] move sync failed:", err?.message)); // an area boost moves with the shop
  return Response.json({ ok: true, location: c.data });
}
