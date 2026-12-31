import mongoose from "mongoose";
import { clearAdminShops } from "@/lib/adminHome";
import { connectDB } from "@/lib/db";
import { addMonthToKey, cleanDueDay } from "@/lib/dealsBillingCore";
import { istToday } from "@/lib/dealsCore";
import { bad, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";
import Shop from "@/models/Shop";

/**
 * The shop has paid: its next due date moves one month on (from today, or from the old date if that is still ahead),
 * so it leaves the overdue list. Body: { due } the date the admin saw, so a double click or a second admin can't move it twice.
 */
export async function POST(req, { params }) {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const seen = cleanDueDay((await readJson(req)).due);
  if (!seen) return bad("Missing the due date");
  await connectDB();
  const today = istToday();
  const next = addMonthToKey(seen >= today ? seen : today, 1);
  const res = await Shop.updateOne({ _id: id, dealsFee: { $gt: 0 }, dealsDue: seen }, { $set: { dealsDue: next } });
  if (!res.matchedCount) return bad("This shop’s due date has just changed. Refresh the page.", 409);
  await clearAdminShops(); // the "unpaid" list on the Shops page
  return Response.json({ ok: true, due: next });
}
