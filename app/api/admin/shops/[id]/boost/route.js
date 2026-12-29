import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";
import { boostOnCount } from "@/lib/shopSearch";
import Shop from "@/models/Shop";

/**
 * The admin decides which shops see the Boost page, and gives one shop a discount or free boosts.
 * Body: { on?: boolean, discountPct?: 0-100 (0 = none), free?: 0-1000 }. Only what is sent changes. Off by default.
 */
export async function PATCH(req, { params }) {
  const { error } = await requireApiPerm("deals_billing");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const body = await readJson(req);
  const set = {};
  if ("on" in body) {
    if (typeof body.on !== "boolean") return bad("on must be true or false");
    set.boostOn = body.on;
  }
  if ("discountPct" in body) {
    const n = Number(body.discountPct);
    if (body.discountPct === "" || body.discountPct === null) set.boostDiscountPct = 0;
    else if (!Number.isInteger(n) || n < 0 || n > 100) return bad("The discount must be a whole number from 0 to 100");
    else set.boostDiscountPct = n;
  }
  if ("free" in body) {
    const n = Number(body.free);
    if (body.free === "" || body.free === null) set.boostFree = 0;
    else if (!Number.isInteger(n) || n < 0 || n > 1000) return bad("Free boosts must be a whole number from 0 to 1000");
    else set.boostFree = n;
  }
  if (!Object.keys(set).length) return bad("Send { on }, { discountPct } and/or { free }");
  await connectDB();
  const shop = await Shop.findByIdAndUpdate(id, { $set: set }, { returnDocument: "after" }).select("boostOn boostDiscountPct boostFree").lean();
  if (!shop) return bad("Shop not found", 404);
  return Response.json({ ok: true, on: Boolean(shop.boostOn), discountPct: shop.boostDiscountPct || 0, free: shop.boostFree || 0, onCount: await boostOnCount() });
}
