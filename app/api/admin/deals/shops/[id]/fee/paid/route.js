import mongoose from "mongoose";
import { cleanDueDay } from "@/lib/dealsBillingCore";
import { markPaid } from "@/lib/feeDesk";
import { bad, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";

/**
 * The shop has paid: its next due date moves one month on (from today, or from the old date if that is still ahead), so it leaves the overdue
 * list, and the payment is kept for the Payments page. Body: { due, fee? } as the admin saw them, so a double click or a second admin can't move
 * it twice.
 */
export async function POST(req, { params }) {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const body = await readJson(req);
  const due = cleanDueDay(body.due);
  if (!due) return bad("Missing the due date");
  const r = await markPaid(id, { due, fee: body.fee }, user.email);
  return r.error ? bad(r.error, r.status) : Response.json(r);
}
