import mongoose from "mongoose";
import { clearNearbyCache } from "@/lib/deals";
import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { cleanPhoneNative } from "@/lib/phone";
import { requireApiPerm } from "@/lib/session";
import { clearShopCache } from "@/lib/shopCache";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

/**
 * The admin sets the shop's own phone number (the "Call" button in the Nearby Deals app) for a products-only (lari wala) shop,
 * so the vendor doesn't have to type it. Body: { phone }. Empty removes it.
 */
export async function PUT(req, { params }) {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const { phone } = await readJson(req);
  if (typeof phone !== "string") return bad("Enter a phone number (leave it empty to remove it)");
  const r = cleanPhoneNative(phone);
  if (r.error) return bad(r.error);
  await connectDB();
  if (!(await DealsAccess.exists({ _id: id, on: true }))) return bad("This is only for shops that use the products-only link. Switch the link on first.");
  const shop = await Shop.findOneAndUpdate({ _id: id }, r.value ? { $set: { publicPhone: r.value } } : { $unset: { publicPhone: "" } }, { returnDocument: "after" }).select("slug").lean();
  if (!shop) return bad("Shop not found", 404);
  clearNearbyCache();
  clearShopCache(shop.slug); // the shop's own page keeps the number for a while: show the new one at once
  return Response.json({ ok: true, phone: r.value });
}
