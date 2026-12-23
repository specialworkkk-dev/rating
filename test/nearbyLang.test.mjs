import assert from "node:assert/strict";
import test from "node:test";
import { catName, cleanNbLang, endsLabel, fillNb, fmtKmT, NB, nbt, pl, shareDealText, shareShopText } from "../lib/nearbyLang.js";

const keys = (o) => Object.keys(o).sort();
const holes = (s) => (String(s).match(/\{[a-zA-Z]+\}/g) || []).sort().join(",");

test("English, Hindi and Gujarati have exactly the same words", () => {
  assert.deepEqual(keys(NB.hi), keys(NB.en), "Hindi is missing or has extra keys");
  assert.deepEqual(keys(NB.gu), keys(NB.en), "Gujarati is missing or has extra keys");
});

test("every translation keeps the same {placeholders} and is not empty", () => {
  for (const k of keys(NB.en)) {
    for (const l of ["hi", "gu"]) {
      assert.ok(String(NB[l][k]).trim(), `${l}.${k} is empty`);
      assert.equal(holes(NB[l][k]), holes(NB.en[k]), `${l}.${k} has different {placeholders}`);
    }
  }
});

test("language picking falls back to English", () => {
  assert.equal(cleanNbLang("hi"), "hi");
  assert.equal(cleanNbLang("gu"), "gu");
  assert.equal(cleanNbLang("fr"), "en");
  assert.equal(cleanNbLang(undefined), "en");
  assert.equal(nbt("xx"), NB.en);
});

test("one / many words and numbers", () => {
  for (const l of ["en", "hi", "gu"]) {
    const t = nbt(l);
    assert.ok(!pl(t, "shopsNear", 1).includes("{"));
    assert.ok(pl(t, "shopsNear", 7).includes("7"));
  }
  assert.equal(pl(NB.en, "shops", 1), "1 shop");
  assert.equal(pl(NB.en, "shops", 3), "3 shops");
  assert.equal(fillNb("a {x} b {x}", { x: 1 }), "a 1 b 1");
});

test("distance, time left, category in each language", () => {
  assert.equal(fmtKmT(NB.en, 0.4), "400 m");
  assert.equal(fmtKmT(NB.en, 2.34), "2.3 km");
  assert.equal(fmtKmT(NB.hi, 12.6), "13 कि.मी.");
  assert.equal(fmtKmT(NB.en, null), "");
  assert.equal(endsLabel(NB.en, 0), "Ends today");
  assert.equal(endsLabel(NB.en, 1), "Ends tomorrow");
  assert.equal(endsLabel(NB.en, 4), "4 days left");
  assert.ok(endsLabel(NB.gu, 4).includes("4"));
  assert.equal(catName({ en: "Food", hi: "खाना" }, "hi"), "खाना");
  assert.equal(catName({ en: "Food", hi: "खाना" }, "gu"), "Food", "no Gujarati name: English");
  assert.equal(catName(null, "hi"), "");
});

test("share messages keep what the shop typed exactly and use the reader's language", () => {
  const d = { name: "Amul Milk 1L", newPrice: 60, oldPrice: 70, percent: 14 };
  const shop = { name: "Raju Kirana", area: "Satellite" };
  const en = shareDealText(NB.en, d, shop, "https://x/y");
  assert.equal(en, "🏷️ 14% off Amul Milk 1L for ₹60 (was ₹70) at Raju Kirana, Satellite. See it: https://x/y");
  for (const l of ["hi", "gu"]) {
    const m = shareDealText(NB[l], d, shop, "https://x/y");
    assert.ok(m.includes("Amul Milk 1L") && m.includes("Raju Kirana") && m.includes("Satellite") && m.includes("https://x/y") && m.includes("₹60"), l);
    assert.ok(!/\{[a-z]+\}/.test(m), `${l}: unfilled placeholder`);
  }
  assert.ok(shareShopText(NB.en, shop, 30, "u").startsWith("🏷️ Up to 30% off at Raju Kirana"));
  assert.ok(shareShopText(NB.en, shop, null, "u").includes("Offers at Raju Kirana"));
});
