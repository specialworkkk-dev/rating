// Hold-to-discount for shop owners: pure logic, no database, no framework.
// (Kept free of "@/..." imports so `npm test` can run it with plain Node.)
//
// A shop owner links a wallet by signing a short message (this proves they own
// it, costs nothing and moves no funds). The more RBT the wallet holds, the
// bigger the discount on the BASE plan price. The Offers add-on is not discounted.
import { randomBytes } from "node:crypto";
import { getAddress, isAddress } from "ethers/address"; // just the address part: the whole library is slow to load
import { MAX_HOLD_DISCOUNT_PCT } from "./pricing.js";

export const CHALLENGE_MS = 10 * 60_000; // a signing request is valid for 10 minutes

/** Hold at least `min` RBT (whole tokens) to get `pct` % off the base plan. */
export const DEFAULT_TIERS = [
  { min: 10_000, pct: 10 },
  { min: 50_000, pct: 25 },
];

/**
 * Tiers from TOKEN_DISCOUNT_TIERS, e.g. "10000:10,50000:25".
 * Anything invalid falls back to the defaults, with a warning to show the admin.
 * @returns {{ tiers: {min:number, pct:number}[], warning: string|null }}
 */
export function parseTiers(text) {
  if (!text || !String(text).trim()) return { tiers: DEFAULT_TIERS, warning: null };
  const tiers = [];
  for (const part of String(text).split(",")) {
    const [minText, pctText] = part.split(":").map((s) => s?.trim());
    const min = Number(minText);
    const pct = Number(pctText);
    if (!(min > 0) || !Number.isFinite(min) || !Number.isInteger(pct) || pct < 1 || pct > MAX_HOLD_DISCOUNT_PCT) {
      return { tiers: DEFAULT_TIERS, warning: `TOKEN_DISCOUNT_TIERS is invalid (“${part.trim()}”): using the defaults. Use “10000:10,50000:25”, each discount 1–${MAX_HOLD_DISCOUNT_PCT}%.` };
    }
    tiers.push({ min, pct });
  }
  tiers.sort((a, b) => a.min - b.min);
  for (let i = 1; i < tiers.length; i++) {
    if (tiers[i].pct <= tiers[i - 1].pct || tiers[i].min === tiers[i - 1].min) {
      return { tiers: DEFAULT_TIERS, warning: "TOKEN_DISCOUNT_TIERS is invalid: a bigger holding must give a bigger discount. Using the defaults." };
    }
  }
  return { tiers, warning: null };
}

/** The discount % for a balance: the highest tier the balance reaches, else 0. */
export function discountForBalance(balance, tiers) {
  let pct = 0;
  for (const t of tiers) if (balance >= t.min) pct = t.pct;
  return pct;
}

/** The next tier above the balance (to tell the owner what to hold for more), or null. */
export function nextTier(balance, tiers) {
  return tiers.find((t) => balance < t.min) || null;
}

/** Price after a discount, in whole rupees. */
export const discountedPrice = (price, pct) => Math.round((price * (100 - pct)) / 100);

// ---- Proving the owner controls a wallet --------------------------------

/** The exact text the owner's wallet is asked to sign. */
export function walletMessage({ shopId, address, nonce, issuedAt, domain }) {
  return [
    "Review Booster: link my wallet to my shop",
    ...(domain ? [`Site: ${domain}`] : []), // ties the signature to this website only
    `Shop: ${shopId}`,
    `Wallet: ${getAddress(address)}`,
    `Nonce: ${nonce}`,
    `Issued: ${new Date(issuedAt).toISOString()}`,
    "",
    "Signing only proves this wallet is yours. It is free and moves no funds or tokens.",
  ].join("\n");
}

export const newNonce = () => randomBytes(16).toString("hex");

/** True only if `signature` is a valid signature of `message` by `address`. */
export async function verifyWalletSignature({ message, signature, address }) {
  try {
    if (!isAddress(address) || typeof signature !== "string") return false;
    const { verifyMessage } = await import("ethers/hash"); // loaded only when a wallet is being linked
    return getAddress(verifyMessage(message, signature)) === getAddress(address);
  } catch {
    return false;
  }
}
