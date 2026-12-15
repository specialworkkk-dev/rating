import mongoose from "mongoose";
import { bad, readJson } from "@/lib/http";
import { requireApiRole } from "@/lib/session";
import Offer from "@/models/Offer";

/** The owner stops or restarts the wheel on one of their offers. Body: { enabled: boolean }. */
export async function PATCH(req, { params }) {
  const { user, error } = await requireApiRole("owner");
  if (error) return error;
  const { offerId } = await params;
  if (!mongoose.isValidObjectId(offerId)) return bad("Invalid offer id");
  const { enabled } = await readJson(req);
  if (typeof enabled !== "boolean") return bad("enabled must be true or false");
  const res = await Offer.updateOne({ _id: offerId, shopId: user.shopId, "wheel.prizes.0": { $exists: true } }, { $set: { "wheel.enabled": enabled } });
  if (!res.matchedCount) return bad("Offer not found", 404);
  return Response.json({ ok: true, enabled });
}
