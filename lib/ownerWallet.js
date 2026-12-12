// What the owner's wallet card shows: the linked wallet, balance and discount.
import { holdDiscountPct, shopPrice } from "@/lib/pricing";
import { discountedPrice, nextTier } from "@/lib/holdDiscountCore";

/** JSON-safe state for the card (and for API replies). */
export function walletState(shop, status) {
  const pct = holdDiscountPct(shop);
  const balance = Number.isFinite(shop.tokenBalance) ? shop.tokenBalance : null;
  const list = shopPrice(shop);
  return {
    active: status.active,
    tiers: status.tiers,
    wallet: shop.tokenWallet || null,
    balance,
    discountPct: pct,
    checkedAt: shop.tokenCheckedAt ? new Date(shop.tokenCheckedAt).toISOString() : null,
    listPrice: list,
    price: discountedPrice(list, pct),
    next: balance != null || shop.tokenWallet ? nextTier(balance ?? 0, status.tiers) : status.tiers[0] || null,
  };
}
