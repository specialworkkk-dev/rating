import { SLUG_RE } from "@/lib/shopInput";
import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { plainLinkCard } from "@/lib/linkCardCore";
import { isShopActive } from "@/lib/shop";
import { shopTag } from "@/lib/shopCache";
import Shop from "@/models/Shop";
import ShopPage from "@/models/ShopPage";

/**
 * A shop's link card as the public pages need it, or null when there is nothing to show
 * (no such shop, the card is off, the shop isn't live, or the page it points at isn't available).
 * Kept apart from the rating page's caches on purpose; cleared with the shop cache (clearShopCache).
 */
export async function getLinkCard(slug) {
  try {
    return await cached(slug);
  } catch {
    return null; // a database hiccup is never remembered (a thrown error isn't cached)
  }
}

function cached(slug) {
  const key = String(slug).toLowerCase();
  if (key.length > 60 || !SLUG_RE.test(key)) return Promise.resolve(null); // not a possible shop address
  return unstable_cache(
    async () => {
      await connectDB();
      const s = await Shop.findOne({ slug: key }).select("name slug status trialEndsAt paidUntil offersEnabled shopPageEnabled linkCard").lean();
      if (!s) return null;
      const card = plainLinkCard(s.linkCard);
      if (!card.on || !isShopActive(s)) return null;
      if (card.target === "offers" && !s.offersEnabled) return null;
      if (card.target === "shop") {
        const page = s.shopPageEnabled ? await ShopPage.findOne({ shopId: s._id }).select("published").lean() : null;
        if (!page?.published) return null;
      }
      return { name: s.name, slug: s.slug, ...card };
    },
    ["link-card-v1", key],
    { tags: [shopTag(key)], revalidate: 3600 }
  )();
}
