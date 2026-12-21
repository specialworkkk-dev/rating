import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { cleanDealsLimit, DEALS_LIMIT_MAX } from "@/lib/dealsCore";
import { bad, readJson } from "@/lib/http";
import { requireApiRole } from "@/lib/session";
import Shop from "@/models/Shop";

/** The admin decides how many products a shop may show (0 = none, the shop is not in the app). Body: { dealsLimit }. */
export async function PATCH(req, { params }) {
  const { error } = await requireApiRole("admin");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const { dealsLimit } = await readJson(req);
  const n = cleanDealsLimit(dealsLimit);
  if (n == null) return bad(`The limit is a whole number from 0 to ${DEALS_LIMIT_MAX}`);
  await connectDB();
  const res = await Shop.updateOne({ _id: id }, { $set: { dealsLimit: n } });
  if (!res.matchedCount) return bad("Shop not found", 404);
  return Response.json({ ok: true, dealsLimit: n });
}
