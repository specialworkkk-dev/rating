// Permanently delete a shop and everything stored for it. Used by the admin's
// "Delete shop" button. Cannot be undone.
import mongoose from "mongoose";
import { clearNearbyCache } from "@/lib/deals";
import { dayDiff } from "@/lib/dealsBillingCore";
import { istToday } from "@/lib/dealsCore";
import { offPeriods } from "@/lib/offDaysCore";
import { keepPaymentsOnly } from "@/lib/shopPayments";
import { openBoosts } from "@/lib/shopMoney";
import { clearShopCache } from "@/lib/shopCache";
import AdCampaign from "@/models/AdCampaign";
import AdStat from "@/models/AdStat";
import Boost from "@/models/Boost";
import CustomerReport from "@/models/CustomerReport";
import Deal from "@/models/Deal";
import DealListing from "@/models/DealListing";
import DealsAccess from "@/models/DealsAccess";
import DealReaction from "@/models/DealReaction";
import DealStat from "@/models/DealStat";
import DealTap from "@/models/DealTap";
import NearbyRemind from "@/models/NearbyRemind";
import DirectTap from "@/models/DirectTap";
import Feedback from "@/models/Feedback";
import Follower from "@/models/Follower";
import Offer from "@/models/Offer";
import { deleteImage, deleteLogo } from "@/lib/imageStore";
import OfferUsage from "@/models/OfferUsage";
import LinkStat from "@/models/LinkStat";
import ShopPage from "@/models/ShopPage";
import WheelSpin from "@/models/WheelSpin";
import WhatsAppOptIn from "@/models/WhatsAppOptIn";
import RateLimit from "@/models/RateLimit";
import Rating from "@/models/Rating";
import Scan from "@/models/Scan";
import Shop from "@/models/Shop";
import ShopDay from "@/models/ShopDay";
import ShopMonth from "@/models/ShopMonth";
import ShopTotals from "@/models/ShopTotals";
import User from "@/models/User";

/** Days after which a closed shop's data must be gone (our Privacy Policy and Terms). */
export const DELETE_WITHIN_DAYS = 90;
/** Show a reminder on the admin list from this many days after a shop stopped. */
export const DELETE_REMINDER_DAYS = 75;

/**
 * When a shop stopped being live: paused by the admin, or its trial / paid
 * period ended. Null while it is live. Pausing a shop whose plan had already
 * ended doesn't start the 90 days again.
 */
export function inactiveSince(shop, now = new Date()) {
  const paused = shop.status === "paused";
  const plan = paused ? shop.pausedFrom : shop.status;
  const end = plan === "trial" ? shop.trialEndsAt : paused && plan !== "active" ? null : shop.paidUntil;
  const ended = end && new Date(end) <= now ? end : null;
  if (!paused) return ended;
  const at = shop.pausedAt || shop.updatedAt || null;
  return ended && (!at || new Date(ended) < new Date(at)) ? ended : at;
}

/**
 * A live shop on a fixed monthly price that has not paid for a long time: the day it was due, else null. Its plan has no end date, so nothing else
 * says that it may have closed.
 */
export function unpaidSince(shop, now = new Date()) {
  if (!(shop.dealsFee > 0) || !shop.dealsDue || inactiveSince(shop, now)) return null;
  return dayDiff(shop.dealsDue, istToday(now)) >= DELETE_REMINDER_DAYS ? shop.dealsDue : null;
}

/**
 * The money of a deleted shop stays in the admin's totals, without anything that says whose it was: a boost it paid for keeps its kind, days and
 * amount (one still running is closed with what goes back), and its product bill keeps the days and the price. The rest is deleted.
 */
async function keepMoneyOnly(shop) {
  const shopId = shop._id;
  const today = istToday();
  for (const b of await openBoosts(shopId, today)) {
    await Boost.updateOne({ _id: b._id, status: "paid" }, { $set: { status: "cancelled", endedAt: new Date(), refundDue: b.back.amount, usedDays: b.back.used } });
  }
  // The banners made for its boosts stop with the shop (their pictures go to the nightly sweep), with all views and taps, also those of a banner
  // that was taken off before (its campaign is gone, the boost still knows its number). The boosts themselves come last: a deletion that breaks off
  // and is run again finds its banners through them.
  const boosts = await Boost.find({ shopId }).select("campaignId").lean();
  const ids = boosts.flatMap((b) => [b._id, b.campaignId]).filter(Boolean);
  const made = { boostId: { $exists: true }, $or: [{ boostId: { $in: boosts.map((b) => b._id) } }, { "target.kind": "shop", "target.value": shop.slug }] };
  await AdStat.deleteMany({ adId: { $in: [...ids, ...(await AdCampaign.find(made).distinct("_id"))] } });
  await AdCampaign.deleteMany(made);
  const paid = { price: { $gt: 0 }, $or: [{ status: "paid" }, { status: "cancelled", refundDue: { $exists: true } }] };
  await Boost.deleteMany({ shopId, $nor: [paid] });
  await Boost.updateMany({ shopId }, { $set: { shopGone: true, shopName: "(deleted shop)" }, $unset: { shopSlug: "", image: "", note: "", adminNote: "", payRef: "", lat: "", lng: "", campaignId: "" } });
  await keepPaymentsOnly(shop);
  // (A shop on a fixed monthly price is not on the per-product bill, so it leaves none of these behind.)
  await DealListing.deleteMany({ shopId, ...(shop.dealsFee > 0 ? {} : { $or: [{ price: { $not: { $gt: 0 } } }, { from: { $gt: today } }] }) });
  await DealListing.updateMany(
    { shopId },
    [{ $set: { to: { $min: ["$to", today] }, hides: { $concatArrays: [{ $ifNull: ["$hides", []] }, { $literal: offPeriods(shop) }] } } }, { $unset: "name" }],
    { updatePipeline: true }
  );
}

export async function deleteShopAndData(shopId) {
  const sid = new mongoose.Types.ObjectId(String(shopId));
  const shop = await Shop.findById(sid).lean();
  if (!shop) return null;

  // Photo addresses first (the records are deleted below); the photos themselves go at the very end, so a slow storage can never leave records pointing at missing photos.
  const urls = [
    ...(await Offer.find({ shopId: sid, imageUrl: { $exists: true } }).select("imageUrl").lean()).map((o) => o.imageUrl),
    ...(await Deal.find({ shopId: sid, imageUrl: { $exists: true } }).select("imageUrl").lean()).map((d) => d.imageUrl),
    shop.dealsPhoto,
    shop.dealsEntrance,
  ].filter(Boolean);

  // Stop new ratings first, so nothing is added while we delete.
  // (One that is paused already keeps its day: the money back and the bill are worked out from it, also when a deletion that broke off is run again.)
  if (shop.status !== "paused") await Shop.updateOne({ _id: sid }, { $set: { status: "paused", pausedAt: new Date(), pausedFrom: shop.status } }, { timestamps: false });
  clearShopCache(shop.slug);

  const id = String(sid);
  const dealIds = await Deal.find({ shopId: sid }).distinct("_id"); // for the "Remind me" requests on its products
  const boostIds = await Boost.find({ shopId: sid }).distinct("_id");
  await keepMoneyOnly(shop);
  // Ordinary banners that open this shop would open an empty page now: they are paused (the admin's record stays).
  const banners = await AdCampaign.updateMany({ "target.kind": "shop", "target.value": shop.slug }, { $set: { paused: true } });
  const [ratings, scans, direct, feedback, days, months] = await Promise.all([
    Rating.deleteMany({ shopId: sid }),
    Scan.deleteMany({ shopId: sid }),
    DirectTap.deleteMany({ shopId: sid }),
    Feedback.deleteMany({ shopId: sid }),
    ShopDay.deleteMany({ shopId: sid }),
    ShopMonth.deleteMany({ shopId: sid }),
    ShopTotals.deleteOne({ _id: sid }),
    // Offers (premium): followers, sent offers, usage, WhatsApp list.
    Follower.deleteMany({ shopId: sid }),
    Offer.deleteMany({ shopId: sid }),
    OfferUsage.deleteMany({ shopId: sid }),
    WhatsAppOptIn.deleteMany({ shopId: sid }),
    LinkStat.deleteMany({ shopId: sid }),
    ShopPage.deleteMany({ shopId: sid }),
    WheelSpin.deleteMany({ shopId: sid }),
    Deal.deleteMany({ shopId: sid }),
    DealTap.deleteMany({ shopId: sid }),
    DealReaction.deleteMany({ shopId: sid }),
    DealStat.deleteMany({ shopId: sid }),
    NearbyRemind.deleteMany({ dealId: { $in: dealIds } }),
    DealsAccess.deleteOne({ _id: sid }),
    CustomerReport.deleteMany({ shopId: sid }),
    // Short-lived anti-spam counters for this shop (they expire anyway).
    RateLimit.deleteMany({ _id: { $regex: `^rating:(dev|shopnet):${id}:` } }),
  ]);
  // The owner's login, only if it belongs to this shop and is an owner account.
  const owner = shop.ownerId
    ? await User.deleteOne({ _id: shop.ownerId, role: "owner", shopId: sid })
    : { deletedCount: 0 };
  if (shop.logoUrl) await deleteLogo(shop.logoUrl, sid).catch(() => {}); // (while the shop is still there: if this breaks off, it can be run again)
  await Shop.deleteOne({ _id: sid });
  // The rating page and posters now show "not found", and the shop is gone from Nearby Deals.
  clearShopCache(shop.slug);
  if (shop.dealsLimit > 0 || boostIds.length || banners.modifiedCount) clearNearbyCache();
  // Photos last, a few at a time; a storage hiccup must not undo the deletion (the nightly sweep removes leftovers).
  for (let i = 0; i < urls.length; i += 5) await Promise.all(urls.slice(i, i + 5).map((u) => deleteImage(u).catch(() => {})));

  return {
    name: shop.name,
    slug: shop.slug,
    deleted: {
      ratings: ratings.deletedCount,
      scans: scans.deletedCount,
      googleTaps: direct.deletedCount,
      feedback: feedback.deletedCount,
      dailyCounts: days.deletedCount,
      monthlyCounts: months.deletedCount,
      ownerLogin: owner.deletedCount,
    },
  };
}
