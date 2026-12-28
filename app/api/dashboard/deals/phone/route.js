import { connectDB } from "@/lib/db";
import { clearNearbyCache } from "@/lib/deals";
import { requireShopOwner } from "@/lib/dealsAccess";
import { bad, readJson } from "@/lib/http";
import { cleanPhoneNative } from "@/lib/phone";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { clearShopCache } from "@/lib/shopCache";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

/**
 * A products-only (lari wala) owner saves the shop's phone number: the "Call" button of the Nearby Deals app. Optional:
 * an empty number removes it. Body: { phone }. Only for shops that use the products-only link.
 */
export async function PUT(req) {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  const rl = await rateLimit(`dealphone:${user.shopId}`, { limit: 30, windowMs: HOUR });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const { phone } = await readJson(req);
  if (typeof phone !== "string") return bad("Enter a phone number (leave it empty to remove it)");
  const r = cleanPhoneNative(phone);
  if (r.error) return bad(r.error);
  await connectDB();
  if (!(await DealsAccess.exists({ _id: user.shopId, on: true }))) return bad("Not available", 403);
  const shop = await Shop.findOneAndUpdate({ _id: user.shopId }, r.value ? { $set: { publicPhone: r.value } } : { $unset: { publicPhone: "" } }, { returnDocument: "after" }).select("slug publicPhone").lean();
  if (!shop) return bad("Shop not found", 404);
  clearNearbyCache(); // the Nearby Deals list is kept for a few seconds: show the new number at once
  clearShopCache(shop.slug);
  return Response.json({ ok: true, phone: shop.publicPhone || "" });
}
