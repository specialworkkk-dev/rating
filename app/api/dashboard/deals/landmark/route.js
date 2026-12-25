import { connectDB } from "@/lib/db";
import { clearNearbyCache } from "@/lib/deals";
import { requireShopOwner } from "@/lib/dealsAccess";
import { bad, readJson } from "@/lib/http";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { clearShopCache } from "@/lib/shopCache";
import { cleanLandmark } from "@/lib/walkCore";
import Shop from "@/models/Shop";

/**
 * One short line that helps a customer find the shop ("Next to the blue temple gate"), shown in the walk preview.
 * Body: { landmark: "text" } — empty removes it. For any shop that may list products (the owner, or the password link).
 */
export async function PUT(req) {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  const rl = await rateLimit(`deallandmark:${user.shopId}`, { limit: 30, windowMs: HOUR });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const r = cleanLandmark((await readJson(req)).landmark);
  if (r.error) return bad(r.error);
  await connectDB();
  const shop = await Shop.findOne({ _id: user.shopId, dealsLimit: { $gt: 0 } }).select("_id slug").lean();
  if (!shop) return bad("Products on discount aren’t switched on for your shop", 403);
  await Shop.updateOne({ _id: shop._id }, r.data ? { $set: { dealsLandmark: r.data } } : { $unset: { dealsLandmark: "" } });
  clearNearbyCache();
  clearShopCache(shop.slug);
  return Response.json({ ok: true, landmark: r.data });
}
