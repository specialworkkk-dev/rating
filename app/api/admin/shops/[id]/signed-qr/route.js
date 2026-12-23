import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { requireApiRole } from "@/lib/session";
import { clearShopCache } from "@/lib/shopCache";
import Shop from "@/models/Shop";

/**
 * The admin's switch for a shop's signed rating QR. Body: { on: boolean } or { rotate: true }.
 * on: true  → the shop's printed QR carries a key; only ratings from it count toward the RBT burn.
 * rotate    → a new QR: earlier prints keep working for rating but stop counting toward the burn.
 * Ratings and feedback are never blocked either way.
 */
export async function PATCH(req, { params }) {
  const { error } = await requireApiRole("admin");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const body = await readJson(req);
  await connectDB();
  let update;
  if (typeof body.on === "boolean") update = { $set: { qrSigned: body.on } };
  else if (body.rotate === true) update = [{ $set: { qrVersion: { $min: [9999, { $add: [{ $ifNull: ["$qrVersion", 1] }, 1] }] } } }]; // shops made before this feature have no version stored: that counts as 1
  else return bad("Send { on: true/false } or { rotate: true }");
  const rotate = Array.isArray(update);
  const shop = await Shop.findOneAndUpdate({ _id: id, ...(rotate ? { qrSigned: true } : {}) }, update, { returnDocument: "after", ...(rotate ? { updatePipeline: true } : {}) })
    .select("slug qrSigned qrVersion")
    .lean();
  if (!shop) return bad(rotate ? "Switch the signed QR on first" : "Shop not found", rotate ? 409 : 404);
  clearShopCache(shop.slug); // the scan call reads these two settings from the shop cache
  return Response.json({ ok: true, qrSigned: Boolean(shop.qrSigned), qrVersion: shop.qrVersion || 1 });
}
