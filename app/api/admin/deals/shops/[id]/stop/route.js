import mongoose from "mongoose";
import { feeDesk, settleStop, showAgain, stopShowing } from "@/lib/feeDesk";
import { bad, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";
import { closingMoney } from "@/lib/shopMoney";

/** What the admin sees before confirming: the money of the fixed price as it is today, and what is left of paid boosts. */
export async function GET(_req, { params }) {
  const { error } = await requireApiPerm("plan");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const [shop, closing] = await Promise.all([feeDesk([id]).then((m) => m.get(id)), closingMoney(id)]);
  if (!shop) return bad("Shop not found", 404);
  return Response.json({ fee: shop.fee, due: shop.due, stopped: shop.stopped, money: shop.money, boosts: closing?.boosts.length || 0, boostLeft: closing?.refund || 0 });
}

/**
 * The admin stops showing a shop on a fixed monthly price to customers, shows it again, or notes that its money is settled.
 * Body: { action: "stop" | "show" | "settle" | "unsettle", due, fee } (what the screen showed). Pausing is a plan decision: needs "plan".
 */
export async function POST(req, { params }) {
  const { user, error } = await requireApiPerm("plan");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const { action, due, fee } = await readJson(req);
  const seen = { due, fee };
  const r =
    action === "stop" ? await stopShowing(id, seen)
    : action === "show" ? await showAgain(id, seen)
    : action === "settle" || action === "unsettle" ? await settleStop(id, seen, action === "settle", user.email)
    : { error: "Unknown action", status: 400 };
  return r.error ? bad(r.error, r.status) : Response.json(r);
}
