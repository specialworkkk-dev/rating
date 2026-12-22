import assert from "node:assert/strict";
import test from "node:test";
import { compareShops, essentialShare, rankShops, shopTier, tierOf } from "../lib/nearbyRank.js";

const d = (category, percent = 10) => ({ id: Math.random().toString(36), category, percent });
const shop = (name, cats, o = {}) => ({ name, slug: name, distanceKm: null, bestPercent: 10, deals: cats.map((c) => d(c)), ...o });
const names = (l) => l.map((s) => s.name);

test("groups: essentials, everyday, treats, style; unknown or missing category is last", () => {
  assert.equal(tierOf("grocery"), 0);
  assert.equal(tierOf("health"), 0);
  assert.equal(tierOf("home"), 1);
  assert.equal(tierOf("sweets"), 2);
  assert.equal(tierOf("fashion"), 3);
  assert.equal(tierOf(undefined), 3);
  assert.equal(tierOf(""), 3);
  assert.equal(tierOf("nonsense"), 3);
});

test("a shop takes its most essential group", () => {
  assert.equal(shopTier(shop("a", ["fashion", "grocery"])), 0);
  assert.equal(shopTier(shop("a", ["fashion", "beauty"])), 2);
  assert.equal(shopTier({ deals: [] }), 3);
  assert.equal(essentialShare(shop("a", ["grocery", "fashion", "food", "fashion"])), 0.5);
});

test("grocery and medicine shops come before sweets, then fashion", () => {
  const r = rankShops([shop("fashion", ["fashion"]), shop("sweets", ["sweets"]), shop("grocery", ["grocery"]), shop("medical", ["health"]), shop("toys", ["kids"])]);
  assert.deepEqual(names(r).slice(0, 2).sort(), ["grocery", "medical"]);
  assert.deepEqual(names(r).slice(2), ["toys", "sweets", "fashion"]);
});

test("a far essential shop still beats a near fashion shop", () => {
  const r = rankShops([shop("fashion", ["fashion"], { distanceKm: 0.2 }), shop("grocery", ["grocery"], { distanceKm: 9 })]);
  assert.deepEqual(names(r), ["grocery", "fashion"]);
});

test("a shop that is mainly essentials beats one that only has a little", () => {
  const r = rankShops([shop("mixed", ["fashion", "fashion", "fashion", "grocery"], { distanceKm: 0.2 }), shop("kirana", ["grocery", "grocery"], { distanceKm: 4 })]);
  assert.deepEqual(names(r), ["kirana", "mixed"]);
});

test("inside a group nearer comes first, then the bigger discount", () => {
  const r = rankShops([
    shop("far", ["grocery"], { distanceKm: 8, bestPercent: 60 }),
    shop("near", ["grocery"], { distanceKm: 0.4, bestPercent: 10 }),
    shop("mid-big", ["grocery"], { distanceKm: 0.6, bestPercent: 50 }),
  ]);
  assert.deepEqual(names(r), ["mid-big", "near", "far"]);
});

test("without a position the bigger discount decides, then the name", () => {
  const r = rankShops([shop("b", ["food"], { bestPercent: 20 }), shop("a", ["food"], { bestPercent: 20 }), shop("c", ["food"], { bestPercent: 40 })]);
  assert.deepEqual(names(r), ["c", "a", "b"]);
});

test("a shop's own products also show essentials first, and the input is not changed", () => {
  const s = shop("general", ["fashion", "grocery", "beauty"]);
  const before = s.deals.map((x) => x.category).join();
  const [r] = rankShops([s]);
  assert.deepEqual(r.deals.map((x) => x.category), ["grocery", "beauty", "fashion"]);
  assert.equal(s.deals.map((x) => x.category).join(), before);
});

test("the comparison is consistent (no shop is both before and after another)", () => {
  const a = shop("a", ["grocery"]);
  const b = shop("b", ["fashion"]);
  assert.ok(compareShops(a, b) < 0 && compareShops(b, a) > 0 && compareShops(a, a) === 0);
});
