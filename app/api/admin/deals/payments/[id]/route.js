import mongoose from "mongoose";
import { removePayment } from "@/lib/feeDesk";
import { bad } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";

/** Takes a payment that was marked by mistake off the list. */
export async function DELETE(_req, { params }) {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid payment id");
  const r = await removePayment(id);
  return r.error ? bad(r.error, r.status) : Response.json(r);
}
