import { clearNearbyCache } from "@/lib/deals";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { cleanDealsLimit, DEALS_LIMIT_MAX, DEAL_MAX_DAYS } from "@/lib/dealsCore";
import { cleanDealsDays, cleanDealsPrice, PRICE_MAX } from "@/lib/dealsBillingCore";
import { bad, readJson } from "@/lib/http";
import { limitUpdate, OFF_FIELDS } from "@/lib/offDaysCore";
import { cleanSlots, SLOTS_MAX } from "@/lib/photoSlotsCore";
import { requireApiPerm } from "@/lib/session";
import Shop from "@/models/Shop";

/**
 * The admin sets one thing about a shop's Nearby Deals. Body has ONE of:
 *  { dealsLimit }  how many products it may show (0 = none, the shop is not in the app)
 *  { maxDays }     the most days a product may stay listed (blank = the shared rule)
 *  { price }       rupees per product per day (blank = the shared price, 0 = free)
 *  { photoSlots }  how many product photos it may store at once (blank = the shared number; only used while photo slots are switched on)
 *  { guideHidden } true / false: hide this shop's landmark line and entrance photo from customers (off by default)
 *  { vegShop }     true / false: a vegetable shop (its products without a type count for the morning vegetable notification; off by default)
 * A new days limit or price applies to products listed after the change; products already listed keep theirs.
 */
export async function PATCH(req, { params }) {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const body = await readJson(req);
  const keys = ["dealsLimit", "maxDays", "price", "vegShop", "guideHidden", "photoSlots"].filter((k) => k in body);
  if (keys.length !== 1) return bad("Send one value at a time");
  const [key] = keys;
  let update;
  let out;
  if (key === "dealsLimit") {
    const n = cleanDealsLimit(body.dealsLimit);
    if (n == null) return bad(`The limit is a whole number from 0 to ${DEALS_LIMIT_MAX}`);
    update = { $set: { dealsLimit: n } };
    out = { dealsLimit: n };
  } else if (key === "maxDays") {
    const n = cleanDealsDays(body.maxDays);
    if (n === undefined) return bad(`Days is a whole number from 1 to ${DEAL_MAX_DAYS}, or leave it blank to use the shared rule`);
    update = n == null ? { $unset: { dealsMaxDays: "" } } : { $set: { dealsMaxDays: n } };
    out = { maxDays: n };
  } else if (key === "photoSlots") {
    const n = cleanSlots(body.photoSlots);
    if (n === undefined) return bad(`Photo slots is a whole number from 1 to ${SLOTS_MAX}, or leave it blank to use the shared number`);
    update = n == null ? { $unset: { dealsPhotoSlots: "" } } : { $set: { dealsPhotoSlots: n } };
    out = { photoSlots: n };
  } else if (key === "guideHidden") {
    if (typeof body.guideHidden !== "boolean") return bad("guideHidden is true or false");
    update = body.guideHidden ? { $set: { dealsGuideHidden: true } } : { $unset: { dealsGuideHidden: "" } };
    out = { guideHidden: body.guideHidden };
  } else if (key === "vegShop") {
    if (typeof body.vegShop !== "boolean") return bad("vegShop is true or false");
    update = body.vegShop ? { $set: { dealsVegShop: true } } : { $unset: { dealsVegShop: "" } };
    out = { vegShop: body.vegShop };
  } else {
    const n = cleanDealsPrice(body.price);
    if (n === undefined) return bad(`The price is from ₹0 to ₹${PRICE_MAX} per product per day, or leave it blank to use the shared price`);
    update = n == null ? { $unset: { dealsPrice: "" } } : { $set: { dealsPrice: n } };
    out = { price: n };
  }
  await connectDB();
  if (key === "dealsLimit") {
    // Switched off (0) or on again: the days in between are not charged.
    const before = await Shop.findById(id).select(OFF_FIELDS).lean();
    if (!before) return bad("Shop not found", 404);
    update = limitUpdate(before, out.dealsLimit);
  }
  const res = await Shop.updateOne({ _id: id }, update);
  if (!res.matchedCount) return bad("Shop not found", 404);
  clearNearbyCache();
  return Response.json({ ok: true, ...out });
}
