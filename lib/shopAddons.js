import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { isShopActive } from "@/lib/shop";
import { shopTag } from "@/lib/shopCache";
import Shop from "@/models/Shop";

// Which extra add-ons a shop has right now, for the customer pages. Kept apart
// from the rating page's cache on purpose. Cleared along with the shop cache
// when the admin changes the shop; otherwise it refreshes every hour.
const NONE = { exists: false, shopPage: false, wheel: false };

export async function getAddonFlags(slug) {
  // A database hiccup must not be remembered for an hour, so errors are caught
  // outside the cache (a thrown error is never cached).
  try {
    return await cachedFlags(slug);
  } catch {
    return NONE;
  }
}

function cachedFlags(slug) {
  const key = String(slug).toLowerCase();
  return unstable_cache(
    async () => {
        await connectDB();
        const s = await Shop.findOne({ slug: key }).select("_id status trialEndsAt paidUntil offersEnabled shopPageEnabled wheelEnabled").lean();
        if (!s) return NONE;
        const active = isShopActive(s);
        return {
          exists: true,
          shopPage: active && Boolean(s.shopPageEnabled),
          wheel: active && Boolean(s.offersEnabled) && Boolean(s.wheelEnabled),
        };
    },
    ["addon-flags-v1", key],
    { tags: [shopTag(key)], revalidate: 3600 }
  )();
}
