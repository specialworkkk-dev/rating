import mongoose from "mongoose";
import { cleanDealsFee, cleanDueDay } from "@/lib/dealsBillingCore";
import { markPaid } from "@/lib/feeDesk";
import { bad, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";

/**
 * The shop has paid: its next due date moves one month on from the old one (from today when the shop was hidden since), and the payment is kept
 * for the Payments page. Body: { due, fee? } as the admin saw them, so a double click or a second admin can't move it twice. Optional:
 * { from, to, amount? }, the first and last day this payment is for, chosen by the admin.
 */
export async function POST(req, { params }) {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const body = await readJson(req);
  const due = cleanDueDay(body.due);
  if (!due) return bad("Missing the due date");
  const own = {};
  if (body.from != null || body.to != null) {
    own.from = body.from ?? "";
    own.to = body.to ?? "";
    own.amount = cleanDealsFee(body.amount);
    if (own.amount === undefined) return bad("Type the amount paid in rupees, 1 or more.");
  }
  const r = await markPaid(id, { due, fee: body.fee }, user.email, own);
  return r.error ? bad(r.error, r.status) : Response.json(r);
}
