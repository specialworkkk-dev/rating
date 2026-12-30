// Permanently delete a shop and everything stored for it. Used by the admin's
// "Delete shop" button. Cannot be undone.
import mongoose from "mongoose";
import { clearNearbyCache } from "@/lib/deals";
import { clearShopCache } from "@/lib/shopCache";
import AdCampaign from "@/models/AdCampaign";
import Boost from "@/models/Boost";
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
import { deleteImage } from "@/lib/imageStore";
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
 * period ended. Null while it is live.
 */
export function inactiveSince(shop, now = new Date()) {
  if (shop.status === "paused") return shop.pausedAt || shop.updatedAt || null;
  const end = shop.status === "trial" ? shop.trialEndsAt : shop.paidUntil;
  return end && new Date(end) <= now ? end : null;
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
  await Shop.updateOne({ _id: sid }, { $set: { status: "paused", pausedAt: new Date() } });
  clearShopCache(shop.slug);

  const id = String(sid);
  const dealIds = await Deal.find({ shopId: sid }).distinct("_id"); // for the "Remind me" requests on its products
  // Paid boosts of this shop: the banners made for them stop with the shop (their pictures go to the nightly sweep).
  const boostIds = await Boost.find({ shopId: sid }).distinct("_id");
  if (boostIds.length) {
    await AdCampaign.deleteMany({ boostId: { $in: boostIds } });
    await Boost.deleteMany({ shopId: sid });
  }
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
    DealListing.deleteMany({ shopId: sid }),
    DealsAccess.deleteOne({ _id: sid }),
    // Short-lived anti-spam counters for this shop (they expire anyway).
    RateLimit.deleteMany({ _id: { $regex: `^rating:(dev|shopnet):${id}:` } }),
  ]);
  // The owner's login, only if it belongs to this shop and is an owner account.
  const owner = shop.ownerId
    ? await User.deleteOne({ _id: shop.ownerId, role: "owner", shopId: sid })
    : { deletedCount: 0 };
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
