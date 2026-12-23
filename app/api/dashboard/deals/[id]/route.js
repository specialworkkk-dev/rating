import { clearNearbyCache } from "@/lib/deals";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { stopCharging } from "@/lib/dealsBilling";
import { bad } from "@/lib/http";
import { deleteProductReactions } from "@/lib/dealReactions";
import { deleteImage } from "@/lib/imageStore";
import { requireShopOwner } from "@/lib/dealsAccess";
import Deal from "@/models/Deal";

/** The owner removes one of their products (and its photo). */
export async function DELETE(_req, { params }) {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Product not found", 404);
  await connectDB();
  await stopCharging(id, user.shopId); // not charged from tomorrow; done first, so a failure leaves the product (and the bill) as they were
  const deal = await Deal.findOneAndDelete({ _id: id, shopId: user.shopId }).lean(); // only their own
  if (!deal) return bad("Product not found", 404);
  await deleteProductReactions(deal._id); // its likes, shares and clicks go with it
  // Only drop the photo if no other product of this shop uses it.
  if (deal.imageUrl && !(await Deal.exists({ shopId: user.shopId, imageUrl: deal.imageUrl }))) await deleteImage(deal.imageUrl).catch(() => {});
  clearNearbyCache();
  return Response.json({ ok: true });
}
