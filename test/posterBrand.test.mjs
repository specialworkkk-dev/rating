import assert from "node:assert/strict";
import { test } from "node:test";
import { BRAND_DEFAULT_TEXT, BRAND_TEXT_MAX, brandLine, brandLines, cleanBrandText, splitBrandLine } from "../lib/posterBrandCore.js";

test("blank lines are allowed and stored as empty", () => {
  assert.deepEqual(cleanBrandText({}).data, { en: "", hi: "", gu: "" });
  assert.deepEqual(cleanBrandText(null).data, { en: "", hi: "", gu: "" });
  assert.deepEqual(cleanBrandText({ en: "  Discounts   on Nearby Deals ", hi: "x" }).data, { en: "Discounts on Nearby Deals", hi: "x", gu: "" });
});

test("a line longer than the limit is refused, counting letters not bytes", () => {
  assert.ok(cleanBrandText({ en: "a".repeat(BRAND_TEXT_MAX + 1) }).error);
  assert.ok(!cleanBrandText({ en: "a".repeat(BRAND_TEXT_MAX) }).error);
  assert.ok(!cleanBrandText({ hi: "छ".repeat(BRAND_TEXT_MAX) }).error); // 40 Hindi letters are 120 bytes but 40 letters
  assert.ok(cleanBrandText({ hi: "छ".repeat(BRAND_TEXT_MAX + 1) }).error);
});

test("the English line (printed with a Latin font) can't hold Hindi or emoji; Hindi and Gujarati lines can", () => {
  assert.ok(cleanBrandText({ en: "छूट" }).error);
  assert.ok(cleanBrandText({ en: "Deals 🔥" }).error);
  assert.ok(!cleanBrandText({ en: "Nearby Deals · ₹ off" }).error);
  assert.ok(!cleanBrandText({ en: "Nearby Deals", hi: "नियरबाय डील्स", gu: "નજીકના ડીલ" }).error);
});

test("brandLine: own line, else English, else the built-in default", () => {
  assert.equal(brandLine({ en: "A", hi: "B" }, "hi"), "B");
  assert.equal(brandLine({ en: "A", hi: "" }, "hi"), "A");
  assert.equal(brandLine({ en: "", hi: "" }, "hi"), BRAND_DEFAULT_TEXT.hi);
  assert.equal(brandLine(undefined, "gu"), BRAND_DEFAULT_TEXT.gu);
  assert.equal(brandLine({}, "xx"), BRAND_DEFAULT_TEXT.en);
  assert.deepEqual(Object.keys(brandLines({ en: "A" })), ["en", "hi", "gu"]);
  assert.equal(brandLines({ en: "A" }).gu, "A");
});

test("the default English line says Nearby Deals and never Review Booster", () => {
  for (const v of Object.values(BRAND_DEFAULT_TEXT)) assert.ok(!/review booster/i.test(v));
  assert.match(BRAND_DEFAULT_TEXT.en, /Nearby Deals/);
});

test("splitBrandLine keeps short lines whole and balances long ones", () => {
  assert.deepEqual(splitBrandLine("Nearby Deals"), ["Nearby Deals"]);
  assert.deepEqual(splitBrandLine("Discounts on Nearby Deals"), ["Discounts on", "Nearby Deals"]);
  assert.deepEqual(splitBrandLine("Nearby Deals पर छूट"), ["Nearby Deals", "पर छूट"]);
  assert.deepEqual(splitBrandLine("Supercalifragilisticexpialidocious"), ["Supercalifragilisticexpialidocious"]);
  assert.deepEqual(splitBrandLine(""), [""]);
});
