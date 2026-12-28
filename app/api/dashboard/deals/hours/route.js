import { connectDB } from "@/lib/db";
import { clearNearbyCache } from "@/lib/deals";
import { requireShopOwner } from "@/lib/dealsAccess";
import { cleanHours } from "@/lib/dealsHours";
import { bad, hasKey, readJson } from "@/lib/http";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { clearShopCache } from "@/lib/shopCache";
import Shop from "@/models/Shop";

/**
 * The shop's opening hours, for "Open now · closes 9 PM" in the Nearby Deals app. Optional: empty times remove them.
 * Body: { open: "09:00", close: "21:00", closedDay: 0-6 or "" }. For any shop that may list products (the owner, or the password link).
 */
export async function PUT(req) {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  const rl = await rateLimit(`dealhours:${user.shopId}`, { limit: 30, windowMs: HOUR });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const body = await readJson(req);
  if (!hasKey(body, "open", "close", "closedDay")) return bad("Nothing to change"); // clearing the hours sends empty times, never nothing
  const r = cleanHours(body);
  if (r.error) return bad(r.error);
  await connectDB();
  const shop = await Shop.findOne({ _id: user.shopId, dealsLimit: { $gt: 0 } }).select("_id slug").lean();
  if (!shop) return bad("Products on discount aren’t switched on for your shop", 403);
  if (!r.data) await Shop.updateOne({ _id: shop._id }, { $unset: { dealsHours: "" } });
  else if (r.data.closedDay == null) await Shop.updateOne({ _id: shop._id }, { $set: { "dealsHours.open": r.data.open, "dealsHours.close": r.data.close }, $unset: { "dealsHours.closedDay": "" } });
  else await Shop.updateOne({ _id: shop._id }, { $set: { dealsHours: r.data } });
  clearNearbyCache();
  clearShopCache(shop.slug);
  return Response.json({ ok: true, hours: r.data });
}
