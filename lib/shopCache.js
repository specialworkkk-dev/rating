import { revalidateTag, unstable_cache } from "next/cache";
import { clearBodyMemo } from "@/lib/bodyMemo";
import { connectDB } from "@/lib/db";
import { publicShop } from "@/lib/shop";
import { SLUG_RE } from "@/lib/shopInput";
import Shop from "@/models/Shop";

// Customer-facing shop data (name, logo, Google link, status) changes rarely,
// so it is cached by Next.js (Vercel's data cache, kept across deployments)
// instead of hitting the database on every QR scan.
//  - Admin changes clear it immediately (clearShopCache).
//  - Otherwise it refreshes at least every hour, so trials and paid periods
//    that end on their own still take effect within the hour (and the rating
//    API always checks the live status anyway).
export const SHOP_CACHE_SECONDS = 3600;

export const shopTag = (slug) => `shop:${String(slug).toLowerCase()}`;

/** Raw, JSON-safe shop fields for a slug (or null), cached per slug. */
export function getCachedShopBySlug(slug) {
  const key = String(slug).toLowerCase();
  if (key.length > 60 || !SLUG_RE.test(key)) return Promise.resolve(null); // not a possible shop address: nothing to cache
  return unstable_cache(
    async () => {
      await connectDB();
      const s = await Shop.findOne({ slug: key }).lean();
      if (!s) return null;
      return {
        _id: String(s._id),
        name: s.name,
        slug: s.slug,
        logoUrl: s.logoUrl || null,
        googlePlaceId: s.googlePlaceId || null,
        status: s.status,
        trialEndsAt: s.trialEndsAt ? s.trialEndsAt.toISOString() : null,
        paidUntil: s.paidUntil ? s.paidUntil.toISOString() : null,
        offersEnabled: Boolean(s.offersEnabled),
        publicPhone: s.publicPhone || null,
        instagramUrl: s.instagramUrl || null,
        facebookUrl: s.facebookUrl || null,
        qrSigned: Boolean(s.qrSigned),
        qrVersion: s.qrVersion || 1,
      };
    },
    ["public-shop-v5", key],
    { tags: [shopTag(key)], revalidate: SHOP_CACHE_SECONDS }
  )();
}

/** The customer-safe view of a shop (or null), from the cache. */
export async function getPublicShop(slug) {
  const s = await getCachedShopBySlug(slug);
  if (!s) return null;
  return publicShop({
    ...s,
    trialEndsAt: s.trialEndsAt ? new Date(s.trialEndsAt) : null,
    paidUntil: s.paidUntil ? new Date(s.paidUntil) : null,
  });
}

/**
 * What the scan call needs of a shop (id, whether it is live, the signed-QR settings), from the cache instead of the database:
 * a scan happens on every single visit, so this removes one database read from each. Dates are real Dates again.
 * Every change to these fields clears the cache at once (clearShopCache), and trial / paid dates are checked against the clock.
 */
export async function getShopForScan(slug) {
  const s = await getCachedShopBySlug(slug);
  if (!s) return null;
  return { ...s, trialEndsAt: s.trialEndsAt ? new Date(s.trialEndsAt) : null, paidUntil: s.paidUntil ? new Date(s.paidUntil) : null };
}

/**
 * Call after any change to a shop. Pass every slug involved (old and
 * new when the link name changes, or a brand-new shop's slug, whose "not
 * found" page may have been cached). The next visitor gets fresh data.
 */
export function clearShopCache(...slugs) {
  // The Nearby Deals lists show shops too (name, phone), and are read from the database: only this server's few-seconds copy has to go.
  // What is saved for that app is dropped by the admin's routes themselves (clearNearbyCache in lib/deals.js), never from here: owners and
  // lari vendors come through here all day, and each time the home page is built again uses up the month's allowance.
  clearBodyMemo();
  for (const slug of new Set(slugs.filter(Boolean).map((s) => String(s).toLowerCase()))) {
    revalidateTag(shopTag(slug), { expire: 0 });
  }
}
