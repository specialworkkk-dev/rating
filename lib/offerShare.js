import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import Offer from "@/models/Offer";
import Shop from "@/models/Shop";

// The picture Facebook / WhatsApp show when a shop's offers link is shared:
// the photo of the shop's latest offer, if it has one. Kept for an hour, so
// a shared link never costs a database read per preview.
export function getShareImage(slug) {
  const key = String(slug).toLowerCase();
  return unstable_cache(
    async () => {
      try {
        await connectDB();
        const shop = await Shop.findOne({ slug: key }).select("_id").lean();
        if (!shop) return null;
        const o = await Offer.findOne({ shopId: shop._id, imageUrl: { $exists: true, $ne: null } }).sort({ sentAt: -1 }).select("imageUrl").lean();
        return o?.imageUrl || null;
      } catch {
        return null;
      }
    },
    ["share-image-v1", key],
    { revalidate: 3600 }
  )();
}
