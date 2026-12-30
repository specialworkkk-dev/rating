import { clearNearbyLists, ownerDeal } from "@/lib/deals";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { recordsOf, stopCharging } from "@/lib/dealsBilling";
import { dayDiff, rulesFor } from "@/lib/dealsBillingCore";
import { istToday } from "@/lib/dealsCore";
import { getDealsSettings } from "@/lib/dealsSettings";
import { cleanKeep, cleanUpdate, listingPlan } from "@/lib/dealsUpdateCore";
import { bad, readJson } from "@/lib/http";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { isShopActive } from "@/lib/shop";
import { deleteProductReactions } from "@/lib/dealReactions";
import { deleteImage } from "@/lib/imageStore";
import { photoSlotsOf, slotsView } from "@/lib/photoSlots";
import { requireShopOwner } from "@/lib/dealsAccess";
import Deal from "@/models/Deal";
import DealListing from "@/models/DealListing";
import Shop from "@/models/Shop";

const full = (n) => `You can show ${n} product${n === 1 ? "" : "s"} at a time. Remove one to put this back.`;

/**
 * The owner updates one of their products: new prices and/or a new last day. Also puts an ended product back.
 * Body: { oldPrice?, newPrice?, percent?, endsOn }, or { keep: true, endsOn } to move only the last day. The name, photo and category stay, so its likes, shares and clicks stay too.
 */
export async function PUT(req, { params }) {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Product not found", 404);
  await connectDB();
  const shop = await Shop.findById(user.shopId).select("_id dealsLimit dealsMaxDays dealsPrice dealsFee name status trialEndsAt paidUntil").lean();
  if (!shop) return bad("Shop not found", 404);
  if (!(shop.dealsLimit > 0)) return bad("Products on discount aren’t switched on for your shop", 403);
  if (!isShopActive(shop)) return bad("Your shop is paused or its plan has ended, so products can’t be changed now. Please contact support.", 403);
  const rl = await rateLimit(`dealedit:${shop._id}`, { limit: 120, windowMs: HOUR });
  if (!rl.ok) return tooMany(rl.retryAfter);

  const body = await readJson(req);
  const rules = rulesFor(shop, await getDealsSettings());
  const now = new Date();
  const before = await Deal.findOne({ _id: id, shopId: shop._id }).lean(); // only their own
  if (!before) return bad("Product not found", 404);
  const live = before.endsAt >= now;
  const keep = body.keep === true;
  // A live product that already runs longer than today's limit (the limit was lowered) keeps that last day when only its price changes.
  const maxDays = live ? Math.max(rules.maxDays, dayDiff(istToday(now), istToday(before.endsAt)) + 1) : rules.maxDays;
  const c = keep ? cleanKeep(body, now, rules.maxDays) : cleanUpdate(body, now, maxDays);
  if (c.error) return bad(c.error);
  // "Keep" never shortens a run that was already made longer (on another phone): answer with the product as it is.
  if (keep && live && before.endsAt >= c.data.endsAt) return Response.json({ deal: ownerDeal(before) });
  if (!live && (await Deal.countDocuments({ shopId: shop._id, endsAt: { $gte: now } })) >= shop.dealsLimit) return bad(full(shop.dealsLimit), 409);

  const purgeAt = new Date(c.data.endsAt.getTime() + 30 * 86400e3);
  const deal = await Deal.findOneAndUpdate({ _id: id, shopId: shop._id }, { $set: { ...c.data, purgeAt }, ...(c.clearCategory ? { $unset: { category: "" } } : {}) }, { new: true }).lean();
  if (!deal) return bad("Product not found", 404);
  const undo = () => Deal.updateOne({ _id: id }, { $set: { oldPrice: before.oldPrice ?? null, newPrice: before.newPrice ?? null, percent: before.percent ?? null, endsAt: before.endsAt, purgeAt: before.purgeAt, ...(before.category ? { category: before.category } : {}) }, ...(before.category ? {} : { $unset: { category: "" } }) });
  // Two taps at the same instant could both pass the check above: if the shop is now over its limit, this one steps back.
  if (!live && (await Deal.countDocuments({ shopId: shop._id, endsAt: { $gte: now } })) > shop.dealsLimit) {
    await undo();
    return bad(full(shop.dealsLimit), 409);
  }
  // The bill: days already shown keep the price they had; only the new days are added.
  try {
    // The newest record of this product: a put-back or a new price makes a new one, and it is the one that carries on.
    const listing = await DealListing.findOne(recordsOf(id)).sort({ from: -1, createdAt: -1 }).select("price from to").lean();
    const plan = listingPlan({ listing, live, price: rules.price, endsOn: istToday(c.data.endsAt), hidden: Boolean(before.hidden), now });
    if (plan.set) {
      const { to } = plan.set;
      // A shorter run: a record that would only start after the new last day was never shown; none may reach past it.
      await DealListing.deleteMany({ dealId: id, from: { $gt: to } });
      await DealListing.updateMany({ ...recordsOf(id), to: { $gt: to } }, { $set: { to } });
      if (to > listing.to) await DealListing.updateOne({ _id: listing._id }, { $set: { to } });
    }
    if (plan.create) {
      const { from, to, price, hides } = plan.create;
      await DealListing.updateOne({ dealId: id, from }, { $set: { to }, $setOnInsert: { shopId: shop._id, name: before.name, price, hides } }, { upsert: true });
    }
  } catch (e) {
    await undo(); // never show days that aren't on the bill
    throw e;
  }
  clearNearbyLists();
  return Response.json({ deal: ownerDeal(deal) });
}

/** The owner removes one of their products (and its photo). */
export async function DELETE(_req, { params }) {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Product not found", 404);
  await connectDB();
  await stopCharging(id, user.shopId); // not charged from tomorrow; done first, so a failure leaves the product (and the bill) as they were
  const deal = await Deal.findOneAndDelete({ _id: id, shopId: user.shopId }).lean(); // only their own
  if (!deal) return bad("Product not found", 404);
  await deleteProductReactions(deal._id); // its likes, shares and clicks go with it
  // Only drop the photo if no other product of this shop uses it.
  if (deal.imageUrl && !(await Deal.exists({ shopId: user.shopId, imageUrl: deal.imageUrl }))) await deleteImage(deal.imageUrl).catch(() => {});
  clearNearbyLists();
  return Response.json({ ok: true, slots: slotsView(await photoSlotsOf({ _id: user.shopId })) }); // the freed slot shows at once
}
