import { getAddress, isAddress } from "ethers";
import { bad, readJson } from "@/lib/http";
import { CHALLENGE_MS, verifyWalletSignature, walletMessage } from "@/lib/holdDiscountCore";
import { holdDiscountStatus, refreshShopDiscount } from "@/lib/holdDiscount";
import { hasAgreedToTerms } from "@/lib/legal";
import { walletState } from "@/lib/ownerWallet";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireApiRole } from "@/lib/session";
import { siteDomain } from "@/lib/site";
import { getTermsVersion } from "@/lib/tokenSettings";
import Shop from "@/models/Shop";

/**
 * Step 2 of linking a wallet: the owner sends the signature of the message from
 * step 1. Body: { address, signature }. A wallet links to one shop only.
 */
export async function POST(req) {
  const { user, error } = await requireApiRole("owner");
  if (error) return error;
  const status = await holdDiscountStatus();
  if (!status.active) return bad("The RBT discount is not available right now", 403);
  const rl = await rateLimit(`walletlink:${user.shopId}`, { limit: 20, windowMs: HOUR });
  if (!rl.ok) return tooMany(rl.retryAfter);

  const { address, signature } = await readJson(req);
  if (typeof address !== "string" || !isAddress(address)) return bad("That is not a valid wallet address");
  const wallet = getAddress(address);
  const shop = await Shop.findById(user.shopId).lean();
  if (!shop) return bad("Shop not found", 404);
  if (!hasAgreedToTerms(shop, await getTermsVersion())) return bad("Please agree to the updated Terms on your dashboard first", 403);

  const ch = shop.walletChallenge;
  if (!ch?.nonce || ch.address !== wallet) return bad("Start again: ask for a new signing request");
  if (Date.now() - new Date(ch.issuedAt).getTime() > CHALLENGE_MS) return bad("That request expired. Please try again.");
  const message = walletMessage({ shopId: String(shop._id), address: wallet, nonce: ch.nonce, issuedAt: ch.issuedAt, domain: await siteDomain() });
  if (!(await verifyWalletSignature({ message, signature, address: wallet }))) return bad("The signature does not match this wallet");

  // Use the request exactly once (a stolen signature can't be replayed), and link the wallet.
  let linked;
  try {
    linked = await Shop.findOneAndUpdate(
      { _id: shop._id, "walletChallenge.nonce": ch.nonce },
      {
        $set: { tokenWallet: wallet.toLowerCase(), tokenWalletLinkedAt: new Date(), tokenDiscountPct: 0 },
        $unset: { walletChallenge: 1, tokenBalance: 1, tokenCheckedAt: 1 },
      },
      { returnDocument: "after", lean: true }
    );
  } catch (err) {
    if (err?.code === 11000) return bad("This wallet is already linked to another shop. Use a different wallet.", 409);
    throw err;
  }
  if (!linked) return bad("That request was already used. Please try again.");

  const r = await refreshShopDiscount(linked, status);
  const fresh = await Shop.findById(shop._id).lean();
  return Response.json({ ...walletState(fresh, status), ...(r.ok ? {} : { warning: "Wallet linked, but we couldn’t read your balance just now. Try “Check my balance” in a minute." }) });
}

/** Re-check the balance now ("Check my balance"). */
export async function PATCH() {
  const { user, error } = await requireApiRole("owner");
  if (error) return error;
  const status = await holdDiscountStatus();
  if (!status.active) return bad("The RBT discount is not available right now", 403);
  const rl = await rateLimit(`walletcheck:${user.shopId}`, { limit: 12, windowMs: HOUR });
  if (!rl.ok) return tooMany(rl.retryAfter);

  const shop = await Shop.findById(user.shopId).lean();
  if (!shop?.tokenWallet) return bad("No wallet linked yet");
  const r = await refreshShopDiscount(shop, status);
  if (!r.ok) return bad("Couldn’t read your balance from the blockchain just now. Please try again in a minute.", 502);
  return Response.json(walletState(await Shop.findById(shop._id).lean(), status));
}

/** Unlink the wallet. The discount stops at once. */
export async function DELETE() {
  const { user, error } = await requireApiRole("owner");
  if (error) return error;
  await Shop.updateOne(
    { _id: user.shopId },
    { $set: { tokenDiscountPct: 0 }, $unset: { tokenWallet: 1, tokenWalletLinkedAt: 1, tokenBalance: 1, tokenCheckedAt: 1, walletChallenge: 1 } }
  );
  return Response.json({ ok: true });
}
