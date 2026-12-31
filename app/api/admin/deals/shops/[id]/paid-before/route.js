import mongoose from "mongoose";
import { BEFORE_MAX } from "@/lib/feeCore";
import { setPaidBefore } from "@/lib/feeDesk";
import { bad, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";

/** How many months a shop had paid before payments were recorded. Body: { months }. */
export async function PUT(req, { params }) {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const { months } = await readJson(req);
  const n = months === "" || months == null ? 0 : Number(months);
  if (typeof months === "boolean" || !Number.isInteger(n) || n < 0 || n > BEFORE_MAX) return bad(`Type a whole number from 0 to ${BEFORE_MAX}`);
  const r = await setPaidBefore(id, n);
  return r.error ? bad(r.error, r.status) : Response.json(r);
}
