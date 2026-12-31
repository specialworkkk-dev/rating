import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { clearNearbyCache } from "@/lib/deals";
import { connectDB } from "@/lib/db";
import { checkPassword } from "@/lib/dealsAccessCore";
import { bad, readJson } from "@/lib/http";
import { limitUpdate, OFF_FIELDS } from "@/lib/offDaysCore";
import { requireApiPerm } from "@/lib/session";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

const STARTING_LIMIT = 5;

/**
 * The admin sets, changes or switches off a shop's "products only" password link.
 * Body: { password?: string, on?: boolean }. A new password switches access on. Any change of password or switching off
 * signs everyone out of that link.
 * Letting someone in while the shop's product limit is still 0 would leave them on a page that says "ask your account manager",
 * so the limit is raised to a starting number (the admin can change it in the table). The answer says so: { limit } is set only then.
 */
export async function PUT(req, { params }) {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const body = await readJson(req);
  const { on } = body;
  const password = typeof body.password === "string" ? body.password.trim() : body.password; // the owner's phone may add a space at the end, so spaces at the ends never count
  await connectDB();
  const shop = await Shop.findById(id).select(OFF_FIELDS).lean();
  if (!shop) return bad("Shop not found", 404);
  const current = await DealsAccess.findById(id).lean();

  const set = {};
  if (password !== undefined) {
    const problem = checkPassword(password);
    if (problem) return bad(problem);
    set.hash = await bcrypt.hash(password, 10);
    set.setAt = new Date();
    set.on = on === false ? false : true; // typing a new password means "let them in"
  } else if (typeof on === "boolean") {
    if (on && !current?.hash) return bad("Set a password first");
    set.on = on;
  } else return bad("Nothing to change");

  const doc = await DealsAccess.findOneAndUpdate({ _id: id }, { $set: set, $inc: { ver: 1 } }, { upsert: true, new: true }).lean();
  let limit;
  if (doc.on && doc.hash && !(shop.dealsLimit > 0)) {
    await Shop.updateOne({ _id: id, $or: [{ dealsLimit: { $lte: 0 } }, { dealsLimit: null }, { dealsLimit: { $exists: false } }] }, limitUpdate(shop, STARTING_LIMIT)); // (the days it was switched off are not charged)
    clearNearbyCache();
    limit = STARTING_LIMIT;
  }
  return Response.json({ ok: true, access: { on: Boolean(doc.on), hasPassword: Boolean(doc.hash), setAt: doc.setAt || null, qrPage: Boolean(doc.qrPage), showCount: Boolean(doc.showCount), showMessages: Boolean(doc.showMessages), shopPoster: Boolean(doc.shopPoster), newScreen: Boolean(doc.newScreen), helpPhone: doc.helpPhone || "" }, ...(limit ? { limit } : {}) });
}
