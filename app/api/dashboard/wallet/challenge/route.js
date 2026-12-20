import { getAddress, isAddress } from "ethers";
import { bad, readJson } from "@/lib/http";
import { CHALLENGE_MS, newNonce, walletMessage } from "@/lib/holdDiscountCore";
import { holdDiscountStatus } from "@/lib/holdDiscount";
import { hasAgreedToTerms } from "@/lib/legal";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireApiRole } from "@/lib/session";
import { siteDomain } from "@/lib/site";
import { getTermsVersion } from "@/lib/tokenSettings";
import Shop from "@/models/Shop";

/**
 * Step 1 of linking a wallet: the owner gives an address and gets a short
 * message to sign. Body: { address }. Returns { message }.
 */
export async function POST(req) {
  const { user, error } = await requireApiRole("owner");
  if (error) return error;
  const status = await holdDiscountStatus();
  if (!status.active) return bad("The RBT discount is not available right now", 403);
  const rl = await rateLimit(`walletchal:${user.shopId}`, { limit: 20, windowMs: HOUR });
  if (!rl.ok) return tooMany(rl.retryAfter);

  const { address } = await readJson(req);
  if (typeof address !== "string" || !isAddress(address)) return bad("That is not a valid wallet address");
  const shop = await Shop.findById(user.shopId).select("_id rulesAcceptedAt termsVersion").lean();
  if (!shop) return bad("Shop not found", 404);
  if (!hasAgreedToTerms(shop, await getTermsVersion())) return bad("Please agree to the updated Terms on your dashboard first", 403);

  const nonce = newNonce();
  const issuedAt = new Date();
  const checksummed = getAddress(address);
  await Shop.updateOne({ _id: shop._id }, { $set: { walletChallenge: { nonce, address: checksummed, issuedAt } } });
  return Response.json({ message: walletMessage({ shopId: String(shop._id), address: checksummed, nonce, issuedAt, domain: await siteDomain() }), expiresInMs: CHALLENGE_MS });
}
