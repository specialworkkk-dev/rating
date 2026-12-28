import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

/**
 * The admin switches the extra owner page parts on or off for one shop's products-only link, each on its own.
 * Body: { on } the rating QR poster, { count } the rating count with stats, { messages } what customers wrote,
 * { poster } the "Special offer" poster for the shop’s Nearby Deals page, { newScreen } the new lari screen for this vendor only (try it before switching it on for all).
 * Does not sign anyone out (unlike a password change): the page simply appears or disappears for the owner.
 */
export async function PUT(req, { params }) {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const body = await readJson(req);
  const set = typeof body.on === "boolean" ? { qrPage: body.on } : typeof body.count === "boolean" ? { showCount: body.count } : typeof body.messages === "boolean" ? { showMessages: body.messages } : typeof body.poster === "boolean" ? { shopPoster: body.poster } : typeof body.newScreen === "boolean" ? { newScreen: body.newScreen } : null;
  if (!set) return bad("Nothing to change");
  await connectDB();
  if (!(await Shop.exists({ _id: id }))) return bad("Shop not found", 404);
  if (!(await DealsAccess.exists({ _id: id, hash: { $exists: true } }))) return bad("This is only for shops that use the products-only link. Set its password first.");
  const doc = await DealsAccess.findOneAndUpdate({ _id: id }, { $set: set }, { upsert: true, new: true }).lean();
  return Response.json({ ok: true, qrPage: Boolean(doc.qrPage), showCount: Boolean(doc.showCount), showMessages: Boolean(doc.showMessages), shopPoster: Boolean(doc.shopPoster), newScreen: Boolean(doc.newScreen) });
}
