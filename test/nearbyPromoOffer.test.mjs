import assert from "node:assert/strict";
import { test } from "node:test";
import { PROMO_LANGS, PROMO_SHAPES, PROMO_THEMES, promoWords } from "../lib/nearbyPromoCore.js";

test("the Special offer design has words in every language", () => {
  assert.ok(PROMO_THEMES.offer);
  for (const { key } of PROMO_LANGS) {
    const o = promoWords(key).offer;
    for (const f of ["ribbon", "l1", "l2", "sub", "scanNow", "card", "foot"]) assert.ok(o[f] && o[f].length > 2, `${key}.${f}`);
    assert.equal(o.badge.length, 3);
    assert.equal(o.chips.length, 3);
  }
});
test("for one shop the line under the big words is the shop's name and area", () => {
  assert.equal(promoWords("en", { name: "Sharma Sweets", area: "Bopal" }).offer.sub, "Sharma Sweets · Bopal");
  assert.equal(promoWords("en", { name: "Sharma Sweets", area: "" }).offer.sub, "Sharma Sweets");
  assert.equal(promoWords("en").offer.sub, "Discounts from shops near you");
});
test("the default badge makes no discount promise", () => {
  for (const { key } of PROMO_LANGS) assert.ok(!promoWords(key).offer.badge.some((t) => /\d/.test(t)));
});
test("A5 print size exists and is A-series shaped", () => {
  const s = PROMO_SHAPES.a5;
  assert.ok(Math.abs(s.h / s.w - Math.SQRT2) < 0.01);
});
