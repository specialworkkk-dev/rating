import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { cleanPhone } from "@/lib/phone";
import { requireApiPerm } from "@/lib/session";
import DealsAccess from "@/models/DealsAccess";

/**
 * The admin sets the help phone number of a products-only (lari wala) shop: it appears under the sign-in box after the
 * owner has typed a wrong password 5 times, so they can call and ask for a new one. Body: { phone }. Empty removes it.
 */
export async function PUT(req, { params }) {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const r = cleanPhone((await readJson(req)).phone);
  if (r.error) return bad(r.error);
  await connectDB();
  const res = await DealsAccess.updateOne({ _id: id }, r.value ? { $set: { helpPhone: r.value } } : { $unset: { helpPhone: "" } });
  if (!res.matchedCount) return bad("This is only for shops that use the products-only link. Set its password first.");
  return Response.json({ ok: true, phone: r.value });
}
