import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";
import { clearShopCache } from "@/lib/shopCache";
import Shop from "@/models/Shop";

/**
 * The admin's switches for the "Nearby Deals" badge above the QR on a shop's posters (both off until switched on).
 * Body: { rating?: boolean, nearby?: boolean }. Only what is sent changes. Ratings, feedback and scans are never touched.
 */
export async function PATCH(req, { params }) {
  const { error } = await requireApiPerm("qr");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const body = await readJson(req);
  const set = {};
  for (const [key, field] of [["rating", "brandRatingPoster"], ["nearby", "brandNearbyPoster"]]) {
    if (key in body) {
      if (typeof body[key] !== "boolean") return bad(`${key} must be true or false`);
      set[field] = body[key];
    }
  }
  if (!Object.keys(set).length) return bad("Send { rating: true/false } and/or { nearby: true/false }");
  await connectDB();
  const shop = await Shop.findByIdAndUpdate(id, { $set: set }, { returnDocument: "after" }).select("slug brandRatingPoster brandNearbyPoster").lean();
  if (!shop) return bad("Shop not found", 404);
  clearShopCache(shop.slug); // the poster files are cached under the shop's tag
  return Response.json({ ok: true, rating: Boolean(shop.brandRatingPoster), nearby: Boolean(shop.brandNearbyPoster) });
}
