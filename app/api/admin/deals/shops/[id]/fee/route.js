import mongoose from "mongoose";
import { clearAdminShops } from "@/lib/adminHome";
import { connectDB } from "@/lib/db";
import { cleanDealsFee, cleanDueDay } from "@/lib/dealsBillingCore";
import { bad, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

/**
 * The admin sets one fixed advertising price per month for a lari wala shop, and when the next payment is due.
 * Body: { fee, due, seenFee?, seenDue? } ("seen": what the screen showed, so another admin's change isn't written over). A blank fee removes the flat price (and the date): the shop is billed per product per day again.
 * The owner then sees only this amount and the date. Only for shops that use the products-only link.
 */
export async function PUT(req, { params }) {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const body = await readJson(req);
  const fee = cleanDealsFee(body.fee);
  if (fee === undefined) return bad("The monthly price is a number from ₹1 to ₹10,00,000, or leave it blank to remove it");
  const due = cleanDueDay(body.due);
  if (due === undefined) return bad("The due date must be a real date");
  await connectDB();
  const now = await Shop.findById(id).select("dealsDue").lean();
  if (!now) return bad("Shop not found", 404);
  if (fee != null && !(await DealsAccess.exists({ _id: id, hash: { $exists: true } }))) return bad("This is only for shops that use the products-only link. Set its password first.");
  const update = fee == null ? { $unset: { dealsFee: "", dealsDue: "" } } : { $set: { dealsFee: fee }, ...(due ? { $set: { dealsFee: fee, dealsDue: due } } : { $unset: { dealsDue: "" } }) };
  if ((due || null) !== (now.dealsDue || null)) update.$unset = { ...update.$unset, dealsStop: "" }; // (a stopped shop: its money was settled for the old date)
  const seen = body.seenFee === undefined ? {} : { dealsFee: body.seenFee === null ? null : Number(body.seenFee), dealsDue: body.seenDue || null };
  const res = await Shop.updateOne({ _id: id, ...seen }, update);
  if (!res.matchedCount) return bad("This shop’s price or due date has just changed. Refresh the page.", 409);
  await clearAdminShops(); // the "unpaid" list on the Shops page
  return Response.json({ ok: true, fee, due: fee == null ? null : due });
}
