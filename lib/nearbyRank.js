// Which shops and products the customer app shows first: the things people need every day come before
// treats, and treats before fashion and gadgets. Plain functions, no imports, so tests can use them.

/** 0 = daily essentials, 1 = everyday needs, 2 = treats & care, 3 = style, gadgets and the rest. */
export const TIER_OF = {
  grocery: 0,
  vegetables: 0,
  health: 0,
  food: 0,
  home: 1,
  kids: 1,
  sweets: 2,
  beauty: 2,
  electronics: 3,
  fashion: 3,
  other: 3,
};
export const TIER_NAMES = ["Daily essentials", "Everyday needs", "Treats & care", "Style & gadgets"];

/** A product with no category (or one we don't know) counts as the last group. */
export const tierOf = (category) => (category in TIER_OF ? TIER_OF[category] : 3);

/** The most essential group among a shop's products: a grocery shop that also sells one kurti is still a grocery shop. */
export const shopTier = (shop) => (shop.deals?.length ? Math.min(...shop.deals.map((d) => tierOf(d.category))) : 3);

/** How much of the shop is daily essentials, 0 to 1. */
export const essentialShare = (shop) => (shop.deals?.length ? shop.deals.filter((d) => tierOf(d.category) === 0).length / shop.deals.length : 0);

const nearBucket = (km) => (km == null ? 0 : km < 1 ? 0 : km < 3 ? 1 : km < 6 ? 2 : 3);

/**
 * Shop order: most essential group first; inside a group the shops that are mainly that thing (not a fashion shop with
 * one tin of biscuits); then nearer ones (when the position is known); then the bigger discount; then the name,
 * so the order never jumps about.
 */
export function compareShops(a, b) {
  const ta = shopTier(a);
  const tb = shopTier(b);
  if (ta !== tb) return ta - tb;
  const ma = essentialShare(a) >= 0.5 || ta > 0 ? 0 : 1; // only the essentials group splits "mainly" from "also"
  const mb = essentialShare(b) >= 0.5 || tb > 0 ? 0 : 1;
  if (ma !== mb) return ma - mb;
  return nearBucket(a.distanceKm) - nearBucket(b.distanceKm) || (b.bestPercent || 0) - (a.bestPercent || 0) || (a.distanceKm ?? 0) - (b.distanceKm ?? 0) || String(a.name).localeCompare(String(b.name));
}

/** The shops in that order, each shop's own products also essentials first (the order they had otherwise is kept). */
export const rankShops = (shops) =>
  [...(shops || [])]
    .sort(compareShops)
    .map((s) => (s.deals.length > 1 && s.deals.some((d, i) => i && tierOf(d.category) < tierOf(s.deals[i - 1].category)) ? { ...s, deals: [...s.deals].sort((x, y) => tierOf(x.category) - tierOf(y.category)) } : s));
