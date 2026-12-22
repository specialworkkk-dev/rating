import { clearNearbyCache } from "@/lib/deals";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { markHidden } from "@/lib/dealsBilling";
import { bad, readJson } from "@/lib/http";
import { requireApiRole } from "@/lib/session";
import Deal from "@/models/Deal";

/** The admin hides (or shows again) one product. Body: { hidden: boolean }. */
export async function PATCH(req, { params }) {
  const { error } = await requireApiRole("admin");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid product id");
  const { hidden } = await readJson(req);
  if (typeof hidden !== "boolean") return bad("hidden must be true or false");
  await connectDB();
  const res = await Deal.updateOne({ _id: id }, { $set: { hidden } });
  if (!res.matchedCount) return bad("Product not found", 404);
  await markHidden(id, hidden); // hidden days are not charged
  clearNearbyCache();
  return Response.json({ ok: true, hidden });
}
