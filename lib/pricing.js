import { addonsPrice } from "./addons.js";

// Each shop has its own monthly price, set by the admin. New shops start here.
export const DEFAULT_MONTHLY_PRICE = 499;
export const MAX_MONTHLY_PRICE = 1_000_000;

export const DEFAULT_OFFERS_PRICE = 199;
export const DEFAULT_OFFERS_LIMIT = 8;

/** The biggest "hold RBT" discount that can ever apply (a safety cap). */
export const MAX_HOLD_DISCOUNT_PCT = 50;

/** The shop's base plan price per month, before any RBT-holder discount (the "list price"). */
export function shopPrice(shop) {
  return Number.isFinite(shop?.monthlyPrice) ? shop.monthlyPrice : DEFAULT_MONTHLY_PRICE;
}

/**
 * The RBT-holder discount in force for this shop, in %. It is a snapshot kept
 * up to date by lib/holdDiscount.js (0 when the feature is off or no wallet).
 */
export function holdDiscountPct(shop) {
  const n = Number(shop?.tokenDiscountPct);
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_HOLD_DISCOUNT_PCT) : 0;
}

/** The base plan price after the RBT-holder discount. Offers is not discounted. */
export function discountedShopPrice(shop) {
  const list = shopPrice(shop);
  return Math.round((list * (100 - holdDiscountPct(shop))) / 100);
}

/** The Offers (premium) add-on price, or 0 when Offers is off. */
export function offersPrice(shop) {
  if (!shop?.offersEnabled) return 0;
  return Number.isFinite(shop?.offersPrice) ? shop.offersPrice : DEFAULT_OFFERS_PRICE;
}

/** What the shop pays per month in total: discounted base + Offers + any other add-ons. */
export const totalPrice = (shop) => discountedShopPrice(shop) + offersPrice(shop) + addonsPrice(shop);

export function formatINR(amount) {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}
