import assert from "node:assert/strict";
import test from "node:test";
import { cappedTotalBy, lariDailyCap } from "../lib/burnGuard.js";
import { checkQrKey, qrKey, ratingQrUrl } from "../lib/shopQr.js";

const S = "test-secret";
const shop = "665f1c2a9b1e8a0012345678";

test("a signed QR key checks out for its own shop and version only", () => {
  const k = qrKey(S, shop, 1);
  assert.match(k, /^1\.[A-Za-z0-9_-]{16}$/);
  assert.equal(checkQrKey(S, k, shop, 1), true);
  assert.equal(checkQrKey(S, k, "665f1c2a9b1e8a0012345679", 1), false, "another shop");
  assert.equal(checkQrKey("other-secret", k, shop, 1), false, "another secret");
  assert.equal(checkQrKey(S, k, shop, 2), false, "after the QR was replaced");
  assert.equal(checkQrKey(S, qrKey(S, shop, 2), shop, 1), false, "a newer key does not open an older QR");
});

test("rotating the QR makes the old print stop counting", () => {
  const old = qrKey(S, shop, 1);
  const fresh = qrKey(S, shop, 2);
  assert.notEqual(old, fresh);
  assert.equal(checkQrKey(S, old, shop, 2), false);
  assert.equal(checkQrKey(S, fresh, shop, 2), true);
});

test("junk keys are refused", () => {
  for (const bad of [undefined, null, "", 5, {}, "1.", "1.short", "0.aaaaaaaaaaaaaaaa", "x.aaaaaaaaaaaaaaaa", `1.${"a".repeat(40)}`, "1.aaaaaaaaaaaaaaaa", qrKey(S, shop, 1) + "x"]) {
    assert.equal(checkQrKey(S, bad, shop, 1), false, String(bad));
  }
  assert.equal(qrKey("", shop, 1), null);
  assert.equal(qrKey(S, shop, 0), null);
  assert.equal(qrKey(S, shop, 1.5), null);
  assert.equal(checkQrKey("", qrKey(S, shop, 1), shop, 1), false);
});

test("the printed link carries the key only for a shop that has the signed QR on", () => {
  assert.equal(ratingQrUrl("https://x.in", { _id: shop, slug: "lari", qrSigned: false }, S), "https://x.in/r/lari");
  const u = ratingQrUrl("https://x.in", { _id: shop, slug: "lari", qrSigned: true, qrVersion: 3 }, S);
  assert.equal(u, `https://x.in/r/lari?k=${qrKey(S, shop, 3)}`);
  assert.equal(ratingQrUrl("https://x.in", { _id: shop, slug: "lari", qrSigned: true }, S), `https://x.in/r/lari?k=${qrKey(S, shop, 1)}`);
  assert.equal(ratingQrUrl("https://x.in", { _id: shop, slug: "lari", qrSigned: true }, ""), "https://x.in/r/lari", "no secret: plain link, never a broken key");
});

test("daily burn limit: shops with no Google listing get half", () => {
  assert.equal(lariDailyCap(300), 150);
  assert.equal(lariDailyCap(1), 1);
  assert.equal(lariDailyCap(7), 3);
  const rows = [
    { shopId: "a", n: 400 }, // normal shop: capped at 300
    { shopId: "b", n: 400 }, // lari shop: capped at 150
    { shopId: "c", n: 100 },
    { shopId: "d", n: -3 },
  ];
  const lari = new Set(["b"]);
  assert.deepEqual(cappedTotalBy(rows, (id) => (lari.has(id) ? 150 : 300)), { counted: 300 + 150 + 100, raw: 900, capped: 2 });
  assert.deepEqual(cappedTotalBy([], () => 300), { counted: 0, raw: 0, capped: 0 });
});
