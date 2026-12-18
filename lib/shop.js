export function googleReviewUrl(placeId) {
  if (!placeId) return null;
  return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;
}

/** A shop's rating page is live only while it is on a valid trial or paid plan. */
export function isShopActive(shop, now = new Date()) {
  if (!shop || shop.status === "paused") return false;
  if (shop.status === "trial") return !shop.trialEndsAt || shop.trialEndsAt > now;
  if (shop.status === "active") return !shop.paidUntil || shop.paidUntil > now;
  return false;
}

/**
 * Why a shop's rating page is off, or null if it is live.
 * "paused" = paused by the admin, "trial_ended", or "payment_due".
 */
export function pauseReason(shop, now = new Date()) {
  if (isShopActive(shop, now)) return null;
  if (shop.status === "paused") return "paused";
  return shop.status === "trial" ? "trial_ended" : "payment_due";
}

/** When a live shop stops being live on its own (trial end or paid-until date), as an ISO string; null if it has no end date. */
export function activeUntil(shop, now = new Date()) {
  if (!isShopActive(shop, now)) return null;
  const end = shop.status === "trial" ? shop.trialEndsAt : shop.paidUntil;
  return end ? new Date(end).toISOString() : null;
}

/** The fields that are safe to send to an anonymous customer. */
export function publicShop(shop) {
  const active = isShopActive(shop);
  return {
    id: String(shop._id),
    name: shop.name,
    slug: shop.slug,
    logoUrl: shop.logoUrl || null,
    active,
    // Lets the (cached) page switch itself off the moment the trial or paid period ends.
    activeUntil: activeUntil(shop),
    googleReviewUrl: active ? googleReviewUrl(shop.googlePlaceId) : null,
    // Offers (premium): show "Follow for offers" only while it is on and the shop is live.
    offers: active && Boolean(shop.offersEnabled),
    publicPhone: shop.publicPhone || null, // for "Call shop" on offer pages
    instagramUrl: shop.instagramUrl || null, // "Follow us on Instagram" on offer pages
    facebookUrl: shop.facebookUrl || null,
    mapsUrl: shop.googlePlaceId
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(shop.name)}&query_place_id=${encodeURIComponent(shop.googlePlaceId)}`
      : null,
  };
}

export const HAPPY_MIN_STARS = 4;
