import test from "node:test";
import assert from "node:assert/strict";
import { bannerFacts, bannerPath, bannerVersion, rs } from "../lib/pushBannerCore.js";

const ID = "b".repeat(24);

test("bannerFacts: only what the picture's font can draw, and only a real discount and price", () => {
  const f = bannerFacts({ name: "Aloo Samosa", percent: 40, newPrice: 49, oldPrice: 80 }, "Sharma Sweets");
  assert.deepEqual(f, { percent: 40, price: 49, was: 80, name: "Aloo Samosa", shop: "Sharma Sweets" });
  assert.equal(bannerFacts({ name: "समोसा", percent: 10 }, "शर्मा").name, "", "another script is left off the picture");
  assert.equal(bannerFacts({ name: "x", percent: 10 }, "शर्मा").shop, "");
  assert.equal(bannerFacts({ name: "x", percent: 0 }).percent, null);
  assert.equal(bannerFacts({ name: "x", percent: 120 }).percent, null);
  assert.equal(bannerFacts({ name: "x", newPrice: 50, oldPrice: 40 }).was, null, "a higher 'was' price only is shown when it is higher than the price");
  assert.equal(bannerFacts({ name: "x", newPrice: null, oldPrice: 40 }).price, null);
  assert.equal(bannerFacts({ name: "x".repeat(100) }).name.length, 42);
});

test("bannerPath and version: a new version whenever the discount, price or photo changes", () => {
  const d = { id: ID, percent: 40, newPrice: 49, oldPrice: 80, imageUrl: "https://i/x.webp" };
  assert.match(bannerPath(d), new RegExp(`^/api/nearby/pushimg/${ID}\\?v=[a-z0-9]+$`));
  assert.equal(bannerVersion(d), bannerVersion({ ...d }));
  for (const change of [{ percent: 50 }, { newPrice: 45 }, { oldPrice: 90 }, { imageUrl: "https://i/y.webp" }]) assert.notEqual(bannerVersion(d), bannerVersion({ ...d, ...change }));
  assert.equal(bannerPath({ percent: 1 }), null);
  assert.equal(bannerPath({ id: "nope" }), null);
});

test("rs: rupees the Indian way", () => {
  assert.equal(rs(49), "₹49");
  assert.equal(rs(125000), "₹1,25,000");
});
