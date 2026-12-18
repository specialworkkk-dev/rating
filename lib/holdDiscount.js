// Hold-to-discount: shop owners who hold RBT get a discount on the base plan.
// The pure rules are in holdDiscountCore.js; this file talks to the database
// and the blockchain.
//
// It only takes payments by the existing manual way (admin marks paid), so the
// discount is just a number on the shop: Shop.tokenDiscountPct, refreshed by the
// daily cron and by the owner's "Check my balance" button.
import { connectDB } from "@/lib/db";
import { readHolderBalance, tokenConfig } from "@/lib/token";
import { discountForBalance, parseTiers } from "@/lib/holdDiscountCore";
import Shop from "@/models/Shop";

export const TOKEN_SYMBOL = "RBT";

/**
 * Is the feature on right now, and why not if it isn't? Needs the admin switch,
 * a configured token, the owners' Terms (the discount clause) and, on the real
 * network, the lawyer's approval, the same gates as the daily burn.
 */
export async function holdDiscountStatus() {
  const c = await tokenConfig();
  const { tiers, warning } = c.tiersAdmin ? { tiers: c.tiersAdmin, warning: null } : parseTiers(process.env.TOKEN_DISCOUNT_TIERS);
  const problems = [];
  if (!c.holdDiscountOn) problems.push("The “Hold RBT, get a discount” switch is off");
  if (!c.configured) problems.push("The token is not set up (Token settings, below)");
  if (!c.ownersTold) problems.push("Switch on “Owners told” first, so owners agree to the discount clause in the Terms");
  if (c.network?.real && !c.legalOk) problems.push("Real network: switch on “Lawyer & CA approved”");
  return { active: problems.length === 0, problems, tiers, warning, config: c };
}

/**
 * Re-check one shop's wallet and save the balance and discount.
 * If the blockchain can't be reached, the old discount is kept (never wiped by an outage).
 * @returns {Promise<{ ok: boolean, balance?: number, pct: number, error?: string }>}
 */
export async function refreshShopDiscount(shop, status) {
  status ||= await holdDiscountStatus();
  const wallet = shop.tokenWallet;
  const stale = Number(shop.tokenDiscountPct) || 0;
  if (!status.active || !wallet) {
    if (stale) await Shop.updateOne({ _id: shop._id }, { $set: { tokenDiscountPct: 0 } });
    return { ok: true, pct: 0 };
  }
  try {
    const balance = await readHolderBalance(status.config, wallet);
    const pct = discountForBalance(balance, status.tiers);
    // Only if the same wallet is still linked (it may have been changed meanwhile).
    await Shop.updateOne({ _id: shop._id, tokenWallet: wallet }, { $set: { tokenBalance: balance, tokenDiscountPct: pct, tokenCheckedAt: new Date() } });
    return { ok: true, balance, pct };
  } catch (err) {
    return { ok: false, pct: stale, error: String(err?.shortMessage || err?.message || err).slice(0, 200) };
  }
}

/** Refresh every linked shop (daily job, and when the admin flips the switch). */
export async function refreshAllDiscounts({ budgetMs = 20_000 } = {}) {
  await connectDB();
  const status = await holdDiscountStatus();
  if (!status.active) {
    const r = await Shop.updateMany({ tokenDiscountPct: { $gt: 0 } }, { $set: { tokenDiscountPct: 0 } });
    return { status: "off", cleared: r.modifiedCount };
  }
  const started = Date.now();
  // Longest-unchecked first (never-checked first): if the time budget runs out, the next run continues where this one stopped.
  const shops = await Shop.find({ tokenWallet: { $type: "string" } }).sort({ tokenCheckedAt: 1 }).select("_id tokenWallet tokenDiscountPct").lean();
  let updated = 0;
  let failed = 0;
  for (let i = 0; i < shops.length && Date.now() - started < budgetMs; i += 10) {
    const results = await Promise.all(shops.slice(i, i + 10).map((s) => refreshShopDiscount(s, status)));
    for (const r of results) r.ok ? updated++ : failed++;
  }
  return { status: "ok", shops: shops.length, updated, failed };
}
