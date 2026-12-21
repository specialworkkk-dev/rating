// Run with: npm test   (plain Node, no database or blockchain needed)
import assert from "node:assert/strict";
import test from "node:test";
import { Wallet } from "ethers";
import {
  DEFAULT_TIERS,
  discountedPrice,
  discountForBalance,
  newNonce,
  nextTier,
  parseTiers,
  verifyWalletSignature,
  walletMessage,
} from "../lib/holdDiscountCore.js";
import { discountedShopPrice, holdDiscountPct, shopPrice, totalPrice } from "../lib/pricing.js";

test("tiers: default levels", () => {
  assert.deepEqual(parseTiers(undefined), { tiers: DEFAULT_TIERS, warning: null });
  assert.deepEqual(parseTiers("  "), { tiers: DEFAULT_TIERS, warning: null });
});

test("tiers: custom levels are parsed and sorted", () => {
  const { tiers, warning } = parseTiers("50000:25, 5000:5 ,10000:10");
  assert.equal(warning, null);
  assert.deepEqual(tiers, [{ min: 5000, pct: 5 }, { min: 10000, pct: 10 }, { min: 50000, pct: 25 }]);
});

test("tiers: bad input falls back to the defaults with a warning", () => {
  for (const bad of ["abc", "100:0", "100:51", "100:10.5", "-5:10", "100:10,200:10", "100:20,200:10", "100:10,100:20", "100"]) {
    const r = parseTiers(bad);
    assert.deepEqual(r.tiers, DEFAULT_TIERS, bad);
    assert.ok(r.warning, bad);
  }
});

test("discount follows the balance, highest level reached wins", () => {
  assert.equal(discountForBalance(0, DEFAULT_TIERS), 0);
  assert.equal(discountForBalance(9_999.99, DEFAULT_TIERS), 0);
  assert.equal(discountForBalance(10_000, DEFAULT_TIERS), 10);
  assert.equal(discountForBalance(49_999, DEFAULT_TIERS), 10);
  assert.equal(discountForBalance(50_000, DEFAULT_TIERS), 25);
  assert.equal(discountForBalance(1e9, DEFAULT_TIERS), 25);
});

test("next level is shown until the top one is reached", () => {
  assert.deepEqual(nextTier(0, DEFAULT_TIERS), DEFAULT_TIERS[0]);
  assert.deepEqual(nextTier(10_000, DEFAULT_TIERS), DEFAULT_TIERS[1]);
  assert.equal(nextTier(50_000, DEFAULT_TIERS), null);
});

test("prices: 499 → 449 (10%) → 374 (25%); Offers is never discounted", () => {
  assert.equal(discountedPrice(499, 0), 499);
  assert.equal(discountedPrice(499, 10), 449);
  assert.equal(discountedPrice(499, 25), 374);
  const shop = { monthlyPrice: 499, offersEnabled: true, offersPrice: 199, tokenDiscountPct: 25 };
  assert.equal(shopPrice(shop), 499); // list price unchanged
  assert.equal(discountedShopPrice(shop), 374);
  assert.equal(totalPrice(shop), 374 + 199);
});

test("prices: no snapshot, junk or oversized values never over-discount", () => {
  assert.equal(holdDiscountPct({}), 0);
  assert.equal(holdDiscountPct({ tokenDiscountPct: "x" }), 0);
  assert.equal(holdDiscountPct({ tokenDiscountPct: -5 }), 0);
  assert.equal(holdDiscountPct({ tokenDiscountPct: 99 }), 50); // capped
  assert.equal(totalPrice({ monthlyPrice: 0, tokenDiscountPct: 25 }), 0);
});

const base = (address) => ({ shopId: "507f1f77bcf86cd799439011", address, nonce: newNonce(), issuedAt: new Date("2026-12-12T10:00:00Z") });

test("wallet proof: the owner's own signature is accepted", async () => {
  const w = Wallet.createRandom();
  const message = walletMessage(base(w.address));
  const signature = await w.signMessage(message);
  assert.equal(await verifyWalletSignature({ message, signature, address: w.address }), true);
  // lower-case address (how it is stored) works too
  assert.equal(await verifyWalletSignature({ message, signature, address: w.address.toLowerCase() }), true);
});

test("wallet proof: someone else's signature is rejected", async () => {
  const owner = Wallet.createRandom();
  const thief = Wallet.createRandom();
  const message = walletMessage(base(owner.address));
  const signature = await thief.signMessage(message);
  assert.equal(await verifyWalletSignature({ message, signature, address: owner.address }), false);
});

test("wallet proof: a signature for a different message (other nonce / shop) is rejected", async () => {
  const w = Wallet.createRandom();
  const m1 = walletMessage(base(w.address));
  const m2 = walletMessage({ ...base(w.address), shopId: "507f1f77bcf86cd799439012" });
  const signature = await w.signMessage(m1);
  assert.equal(await verifyWalletSignature({ message: m2, signature, address: w.address }), false);
  assert.equal(await verifyWalletSignature({ message: m1 + " ", signature, address: w.address }), false);
});

test("wallet proof: garbage never throws, just fails", async () => {
  const w = Wallet.createRandom();
  const message = walletMessage(base(w.address));
  for (const signature of ["", "0x", "nope", null, undefined, 123]) assert.equal(await verifyWalletSignature({ message, signature, address: w.address }), false);
  assert.equal(await verifyWalletSignature({ message, signature: "0x00", address: "not-an-address" }), false);
});

test("nonces are unique and unguessable-looking", () => {
  const set = new Set(Array.from({ length: 200 }, newNonce));
  assert.equal(set.size, 200);
  assert.match(newNonce(), /^[0-9a-f]{32}$/);
});
