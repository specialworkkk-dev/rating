// Premium add-ons a shop can have, besides Offers. All are OFF until the admin
// switches them on for a shop, and each adds its own monthly price.
// Plain data, safe in the browser.

export const SHOP_PAGE_DEFAULT_PRICE = 149;
export const WHEEL_DEFAULT_PRICE = 99;

// Template packs: sets of extra banner templates sold separately. The standard
// templates (including the Indian designs) stay free for everyone.
export const PACKS = [
  { id: "luxury", label: "Luxury", price: 99, blurb: "Black, gold and marble looks for salons, jewellers, restaurants and premium shops." },
  { id: "kids", label: "Kids", price: 99, blurb: "Bright, playful designs for toy shops, schools, kids’ classes and play areas." },
];
export const packById = (id) => PACKS.find((p) => p.id === id) || null;
export const PACK_IDS = PACKS.map((p) => p.id);

const num = (v, fallback) => (Number.isFinite(v) ? v : fallback);

/** Monthly price of the shop's template packs (the admin's own figure, else the list prices). */
export function packsPrice(shop) {
  const owned = (shop?.packs || []).filter((id) => PACK_IDS.includes(id));
  if (!owned.length) return 0;
  return num(shop?.packsPrice, owned.reduce((a, id) => a + packById(id).price, 0));
}

export const shopPagePrice = (shop) => (shop?.shopPageEnabled ? num(shop?.shopPagePrice, SHOP_PAGE_DEFAULT_PRICE) : 0);
export const wheelPrice = (shop) => (shop?.wheelEnabled ? num(shop?.wheelPrice, WHEEL_DEFAULT_PRICE) : 0);

/** What the extra add-ons (not Offers) cost per month in total. */
export const addonsPrice = (shop) => shopPagePrice(shop) + wheelPrice(shop) + packsPrice(shop);

/** Names of the extra add-ons the shop has, for price lines. */
export function addonLabels(shop) {
  const out = [];
  if (shop?.shopPageEnabled) out.push("Shop page");
  if (shop?.wheelEnabled) out.push("Spin & Win");
  const n = (shop?.packs || []).filter((id) => PACK_IDS.includes(id)).length;
  if (n) out.push(n === 1 ? "1 template pack" : `${n} template packs`);
  return out;
}
