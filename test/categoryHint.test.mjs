import assert from "node:assert/strict";
import test from "node:test";
import { DEAL_CATEGORY_IDS } from "../lib/dealsCore.js";
import { suggestCategory } from "../lib/categoryHint.js";

test("names in English, Hinglish, Hindi and Gujarati give the category", () => {
  const cases = [
    ["Tamatar 1kg", "vegetables"], ["Fresh Tomatoes", "vegetables"], ["टमाटर", "vegetables"], ["ટામેટા તાજા", "vegetables"], ["Kela dozen", "vegetables"],
    ["Ladies chappal", "footwear"], ["जूते", "footwear"], ["ચંપલ", "footwear"],
    ["Hand bag", "bags"], ["पर्स", "bags"], ["Ladies Purse", "bags"],
    ["Jhumka set", "jewellery"], ["ઝુમકા", "jewellery"], ["Necklace", "jewellery"],
    ["Cotton kurti", "fashion"], ["साड़ी", "fashion"], ["Aata 5kg", "grocery"], ["Laddu", "sweets"], ["Samosa", "food"],
  ];
  for (const [name, want] of cases) assert.equal(suggestCategory(name, true), want, name);
});

test("with the extra chips off, shoes, bags and jewellery are Fashion", () => {
  for (const name of ["chappal", "purse", "necklace"]) assert.equal(suggestCategory(name, false), "fashion", name);
});

test("an unknown or empty name gives no suggestion", () => {
  assert.equal(suggestCategory("Qwertyuiop"), "");
  assert.equal(suggestCategory(""), "");
  assert.equal(suggestCategory(null), "");
});

test("every suggested category exists", () => {
  for (const name of ["tamatar", "shoe", "bag", "ring", "kurti", "rice", "cake", "pizza", "mobile", "cream", "bucket", "toy", "medicine"]) {
    const c = suggestCategory(name, true);
    assert.ok(DEAL_CATEGORY_IDS.includes(c), `${name} → ${c}`);
  }
});
