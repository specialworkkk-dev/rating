import { daysAllowed } from "@/lib/boostCore";
import { holdTill } from "@/lib/boostHold";
import { connectDB } from "@/lib/db";
import { clearNearbyLists, ownerDeal } from "@/lib/deals";
import { rulesFor } from "@/lib/dealsBillingCore";
import { cleanDeal, istToday } from "@/lib/dealsCore";
import { getDealsSettings } from "@/lib/dealsSettings";
import { bad, readJson } from "@/lib/http";
import { imageStore, isShopOfferImage } from "@/lib/imageStore";
import { photoSlotsOf, slotsView } from "@/lib/photoSlots";
import { canStorePhoto } from "@/lib/photoSlotsCore";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireShopOwner } from "@/lib/dealsAccess";
import { isShopActive } from "@/lib/shop";
import Deal from "@/models/Deal";
import DealListing from "@/models/DealListing";
import Shop from "@/models/Shop";

const HARD_CAP = 1000; // ended products are cleaned up after 30 days; this only stops runaway scripts, never an ordinary busy vendor

/** The owner adds a product on discount. Body: { name, oldPrice?, newPrice?, percent?, endsOn, imageUrl }. */
export async function POST(req) {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  await connectDB();
  const shop = await Shop.findById(user.shopId).select("_id dealsLimit dealsMaxDays dealsPrice dealsFee dealsLocation dealsPhoto dealsPhotoSlots name status trialEndsAt paidUntil").lean();
  if (!shop) return bad("Shop not found", 404);
  if (!(shop.dealsLimit > 0)) return bad("Products on discount aren’t switched on for your shop", 403);
  if (!isShopActive(shop)) return bad("Your shop is paused or its plan has ended, so products can’t be added now. Please contact support.", 403); // never bill or list for a shop that is off
  if (!Number.isFinite(shop.dealsLocation?.lat)) return bad("Set your shop location first, so customers nearby can find you");
  if (imageStore() && !shop.dealsPhoto) return Response.json({ error: "Add a photo of your shop first, so customers can recognise it when they arrive", code: "need_front" }, { status: 409 });
  const rl = await rateLimit(`dealadd:${shop._id}`, { limit: 60, windowMs: HOUR });
  if (!rl.ok) return tooMany(rl.retryAfter);

  const body = await readJson(req);
  // The same tap sent again (the first reply was lost on a weak network): answer with the product it already made.
  const requestId = typeof body.requestId === "string" && /^[a-z0-9-]{8,40}$/.test(body.requestId) ? body.requestId : null;
  if (requestId) {
    const sent = await Deal.findOne({ shopId: shop._id, requestId }).lean();
    if (sent) return Response.json({ deal: ownerDeal(sent), slots: slotsView(await photoSlotsOf(shop)) }, { status: 201 });
  }
  const rules = rulesFor(shop, await getDealsSettings());
  const c = cleanDeal(body, new Date(), daysAllowed(rules.maxDays, await holdTill(shop._id)));
  if (c.error) return bad(c.error);
  const imageUrl = typeof body.imageUrl === "string" && body.imageUrl ? body.imageUrl : null;
  if (imageUrl && !isShopOfferImage(imageUrl, shop._id, "deals")) return bad("Please upload the photo again");

  // Photo slots (only while the admin has them on): a photo the shop already stores needs no new slot; a new one needs a free slot.
  const slots = await photoSlotsOf(shop);
  if (slots.on && imageUrl && !canStorePhoto(slots, slots.bank.map((p) => p.url), imageUrl)) {
    return Response.json({ error: `Your ${slots.limit} photo slots are full. Remove a product you no longer need, or use one of your earlier photos.`, code: "slots_full", slots: slotsView(slots) }, { status: 409 });
  }

  const now = new Date();
  const [live, all] = await Promise.all([Deal.countDocuments({ shopId: shop._id, endsAt: { $gte: now } }), Deal.countDocuments({ shopId: shop._id })]);
  if (live >= shop.dealsLimit) return bad(`You can show ${shop.dealsLimit} product${shop.dealsLimit === 1 ? "" : "s"} at a time. Remove one to add another.`, 409);
  if (all >= HARD_CAP) return bad("Too many products. Remove the old ones first.", 409);

  const deal = await Deal.create({ shopId: shop._id, ...c.data, imageUrl, ...(requestId ? { requestId } : {}), purgeAt: new Date(c.data.endsAt.getTime() + 30 * 86400e3) });
  // The same tap sent twice at the same moment: both found nothing above. The older product stays, the newer one steps back.
  if (requestId) {
    const older = await Deal.findOne({ shopId: shop._id, requestId, _id: { $lt: deal._id } }).sort({ _id: 1 }).lean();
    if (older) {
      await Deal.deleteOne({ _id: deal._id });
      return Response.json({ deal: ownerDeal(older), slots: slotsView(await photoSlotsOf(shop)) }, { status: 201 });
    }
  }
  // Two taps at the same instant could both pass the check above. Each product counts the live ones created before it:
  // if that already fills the limit, it steps back, so the shop can never end up over its limit (and one of them always stays).
  if ((await Deal.countDocuments({ shopId: shop._id, endsAt: { $gte: now }, _id: { $lt: deal._id } })) >= shop.dealsLimit) {
    await Deal.deleteOne({ _id: deal._id });
    return bad(`You can show ${shop.dealsLimit} product${shop.dealsLimit === 1 ? "" : "s"} at a time. Remove one to add another.`, 409);
  }
  // Photo slots, same idea for two saves at the same instant: photos are counted in the order their products were created, so the later one steps back if it would go over.
  if (slots.on && imageUrl && !slots.bank.some((p) => p.url === imageUrl)) {
    const upTo = await Deal.distinct("imageUrl", { shopId: shop._id, imageUrl: { $type: "string", $ne: "" }, _id: { $lte: deal._id } });
    if (upTo.length > slots.limit) {
      await Deal.deleteOne({ _id: deal._id });
      return Response.json({ error: `Your ${slots.limit} photo slots are full. Remove a product you no longer need, or use one of your earlier photos.`, code: "slots_full", slots: slotsView(await photoSlotsOf(shop)) }, { status: 409 });
    }
  }
  // The record the bill is worked out from: it stays after the product is removed. The price is the one at this moment.
  try {
    await DealListing.create({ _id: deal._id, shopId: shop._id, name: c.data.name, category: c.data.category || undefined, price: rules.price, from: istToday(now), to: istToday(c.data.endsAt) });
  } catch (e) {
    await Deal.deleteOne({ _id: deal._id }); // never show a product that isn't on the bill
    throw e;
  }
  clearNearbyLists();
  return Response.json({ deal: ownerDeal(deal), slots: slotsView(await photoSlotsOf(shop)) }, { status: 201 });
}
