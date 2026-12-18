import { revalidateTag, unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import Offer from "@/models/Offer";
import Shop from "@/models/Shop";

// The picture Facebook / WhatsApp show when a shop's offers link is shared:
// the photo of the shop's latest offer, if it has one. Kept for an hour so a
// shared link never costs a database read per preview; cleared when the owner
// sends or deletes an offer.
const shareTag = (key) => `share-image:${key}`;

export async function getShareImage(slug) {
  const key = String(slug).toLowerCase();
  try {
    // A failure throws out of the cache, so it is never stored for an hour.
    return await unstable_cache(
      async () => {
        await connectDB();
        const shop = await Shop.findOne({ slug: key }).select("_id").lean();
        if (!shop) return null;
        const o = await Offer.findOne({ shopId: shop._id, imageUrl: { $exists: true, $ne: null } }).sort({ sentAt: -1 }).select("imageUrl").lean();
        return o?.imageUrl || null;
      },
      ["share-image-v2", key],
      { revalidate: 3600, tags: [shareTag(key)] }
    )();
  } catch {
    return null;
  }
}

export function refreshShareImage(slug) {
  revalidateTag(shareTag(String(slug).toLowerCase()), { expire: 0 });
}
