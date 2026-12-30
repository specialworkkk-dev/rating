import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { addDays, monthRange, summarize } from "@/lib/dealsBillingCore";
import { listingPlan } from "@/lib/dealsUpdateCore";
import DealListing from "@/models/DealListing";

/** The listings that have at least one day inside [start, end] (optionally for one shop). */
export async function listingsIn(start, end, shopId = null) {
  await connectDB();
  return DealListing.find({ ...(shopId ? { shopId } : {}), from: { $lte: end }, to: { $gte: start } })
    .select("shopId name dealId price from to hides")
    .lean();
}

/** The days a month covers: all of it, or up to today for the current month ("so far"). Days still to come are not billed yet. */
export function billingWindow(month, now = new Date()) {
  const { start, end } = monthRange(month);
  const today = istToday(now);
  return { start, end: end > today ? today : end, open: end >= today };
}

/** What one shop owes this month so far. null if nothing is listed. */
export async function shopMonthBill(shopId, now = new Date()) {
  const month = istToday(now).slice(0, 7);
  const w = billingWindow(month, now);
  const s = summarize(await listingsIn(w.start, w.end, shopId), w.start, w.end).get(String(shopId));
  return { month, products: s?.products || 0, days: s?.days || 0, paise: s?.paise || 0 };
}

/** Every billing record of one product (the first one, and any made when it was put back or extended at a new price). */
export const recordsOf = (dealId) => ({ $or: [{ _id: dealId }, { dealId }] });

/** The day a removed product stops being charged: today (it is not charged from tomorrow). */
export async function stopCharging(dealId, shopId, now = new Date()) {
  await connectDB();
  await DealListing.updateMany({ ...recordsOf(dealId), shopId }, [{ $set: { to: { $min: ["$to", istToday(now)] } } }], { updatePipeline: true });
}

/** stopCharging, for a removal that may still be refused: returns the call that puts the bill back exactly as it was. */
export async function pauseCharging(dealId, shopId) {
  await connectDB();
  const before = await DealListing.find({ ...recordsOf(dealId), shopId }).select("to").lean();
  await stopCharging(dealId, shopId);
  return () => Promise.all(before.map((r) => DealListing.updateOne({ _id: r._id }, { $set: { to: r.to } })));
}

/** The admin hid (or showed) a product: hidden days are not charged. Today still counts (it was shown for part of it). */
export async function markHidden(dealId, hidden, now = new Date()) {
  await connectDB();
  const today = istToday(now);
  if (hidden) {
    await DealListing.updateMany({ ...recordsOf(dealId), hides: { $not: { $elemMatch: { to: null } } } }, { $push: { hides: { from: addDays(today, 1), to: null } } });
  } else {
    await DealListing.updateMany({ ...recordsOf(dealId), hides: { $elemMatch: { to: null } } }, { $set: { "hides.$.to": addDays(today, -1) } });
  }
}

/**
 * Bring a product's bill in line with its new last day `endsOn`: days already shown keep the price they had, only new days are added
 * (lib/dealsUpdateCore.js). `live`: it was still showing; `price`: the shop's rupees per product per day now.
 */
export async function billRun({ dealId, shopId, name, hidden = false, live, price, endsOn, now = new Date() }) {
  // The newest record of this product: a put-back or a new price makes a new one, and it is the one that carries on.
  const listing = await DealListing.findOne(recordsOf(dealId)).sort({ from: -1, createdAt: -1 }).select("price from to").lean();
  const plan = listingPlan({ listing, live, price, endsOn, hidden, now });
  if (plan.set) {
    const { to } = plan.set;
    // A shorter run: a record that would only start after the new last day was never shown; none may reach past it.
    await DealListing.deleteMany({ dealId, from: { $gt: to } });
    await DealListing.updateMany({ ...recordsOf(dealId), to: { $gt: to } }, { $set: { to } });
    if (to > listing.to) await DealListing.updateOne({ _id: listing._id }, { $set: { to } });
  }
  if (plan.create) {
    const { from, to, price: rate, hides } = plan.create;
    await DealListing.updateOne({ dealId, from }, { $set: { to }, $setOnInsert: { shopId, name, price: rate, hides } }, { upsert: true });
  }
}
