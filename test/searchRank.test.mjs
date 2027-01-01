import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyTaste, rankFeed } from "../lib/feedCore.js";
import { filterShops, sortShops } from "../lib/nearbyUi.js";
import { cardLevels, wordFit } from "../lib/searchRank.js";
import { plainName, suggest, suggestable } from "../lib/suggestCore.js";

const shop = (name, products, x = {}) => ({ slug: name.toLowerCase().replace(/\W+/g, "-"), name, area: "Bopal", address: "", distanceKm: 1, bestPercent: 10, ...x, deals: products.map((p, i) => ({ id: `${name}-${i}`, name: p, category: "food", percent: 10, newPrice: 50, oldPrice: 60, endsAt: "2099-01-01T00:00:00Z" })) });

test("how a word is in a name", () => {
  assert.equal(wordFit("green tea", "tea"), 0);
  assert.equal(wordFit("fresh tomatoes 1 kg", "tomato"), 0, "the plural is the word");
  assert.equal(wordFit("milkshake", "milk"), 1);
  assert.equal(wordFit("steak", "tea"), 3);
  assert.equal(wordFit("steak and tea", "tea"), 0, "the best place counts");
  assert.equal(wordFit("onion", "tea"), 9);
  assert.equal(wordFit("टमाटर 1 किलो", "टमाटर"), 0);
  assert.equal(wordFit("आमपापड़", "आम"), 1);
  assert.equal(wordFit("milk 500ml", "ml"), 0, "a word ends between a digit and a letter");
  assert.equal(wordFit("item 1500", "500"), 3);
});

test("the better match first, near shops before far ones, and nobody left out", () => {
  const shops = [shop("Grill", ["Steak"], { distanceKm: 0.2 }), shop("Tea Road Shoes", ["Sandal"], { distanceKm: 0.3 }), shop("Sweets", ["Teacake"], { distanceKm: 0.4 }), shop("Far Tea", ["Tea"], { distanceKm: 300 }), shop("B", ["Green tea"], { distanceKm: 2 }), shop("A", ["Steak", "Masala tea"], { distanceKm: 1 })];
  const out = sortShops(filterShops(shops, { q: "tea" }), "rec", "tea");
  assert.deepEqual(out.map((s) => s.name), ["A", "B", "Sweets", "Tea Road Shoes", "Grill", "Far Tea"]);
  assert.deepEqual(out[0].deals.map((d) => d.name), ["Masala tea", "Steak"], "and in the shop its better product first");
  assert.deepEqual(sortShops(filterShops(shops, { q: "tea" }), "near", "tea").map((s) => s.name)[0], "Grill", "another order the customer chose is kept");
  const feed = rankFeed(out, emptyTaste(20000, 1), { sort: "rec", cap: Infinity, mixCategories: false, match: "tea" });
  assert.deepEqual(feed.map((d) => d.name), ["Masala tea", "Green tea", "Teacake", "Sandal", "Steak", "Steak", "Tea"]);
});

test("plurals find the single word and the other way round; signs alone never find everything", () => {
  for (const [q, ...names] of [["onions", "Onion 1 kg", "Red onions"], ["dresses", "Dress"], ["samosas", "Samosa"], ["kurtis", "Cotton kurti", "Kurtis"], ["shoes", "Shoe", "Shoes"], ["tomatoes", "Tomato", "Tomatoes"], ["boxes", "Gift box"], ["eggs", "Egg"], ["glass", "Glass"], ["lotus", "Lotus"], ["chips", "Chips"]]) {
    for (const n of names) assert.equal(cardLevels(q, filterShops([shop("X", [n])], { q })[0]).shop, 0, `${q}: ${n}`);
  }
  assert.equal(filterShops([shop("Shop of cotton", ["Shirt"])], { q: "shoes" }).length, 0);
  assert.equal(filterShops([shop("X", ["Glas"])], { q: "glass" }).length, 0);
  for (const q of ["--", "- -", "…"]) assert.equal(filterShops([shop("X", ["Onion"])], { q }).length, 0, q);
  assert.ok(cardLevels("milk 500ml", shop("X", ["Amul milk 500ml"])).shop < cardLevels("milk 500ml", shop("X", ["Milkshake 500 ml"])).shop);
});

test("two words: together in one product, a shop's own name, spread over products", () => {
  assert.equal(cardLevels("red onion", shop("X", ["Red onion"])).shop, 0);
  assert.equal(cardLevels("raju lari", shop("Raju Vegetable Lari", ["Potato"])).shop, 0);
  assert.equal(cardLevels("tomato bopal", shop("X", ["Tomato"])).shop, 2);
  assert.equal(cardLevels("tomato onion", shop("X", ["Tomato", "Onion"])).shop, 2);
  assert.equal(cardLevels("tea ice", shop("X", ["Steak", "Price tag"])).shop, 3);
});

test("a name without its size", () => {
  for (const [a, b] of [["Fresh tomatoes 1 kg", "Fresh tomatoes"], ["Samosa plate (2 pieces)", "Samosa plate"], ["Bath soap pack of 4", "Bath soap"], ["Amul milk 500ml", "Amul milk"], ["1 kg Onion", "Onion"], ["આલૂ 1 કિલો", "આલૂ"], ["7 Up", "7 Up"], ["Cold 7up", "Cold 7up"], ["2 dozen Banana", "Banana"], ["50%", "50%"], ["Set of 6", "Set of 6"], ["", ""]]) assert.equal(plainName(a), b);
});

test("suggestions: from the app only, each finds something, as many shops as sell it", () => {
  const shops = [shop("Raju", ["Tomato 1 kg", "Tomato ketchup 200 g"]), shop("Maa", ["Tomato 500g", "Green tomato"]), shop("Tomato House", ["Kurti"])];
  const list = suggestable(shops);
  const got = suggest(list, "tom");
  assert.deepEqual(got.map((x) => x.text), ["Tomato", "Tomato ketchup", "Green tomato", "Tomato House"]);
  assert.equal(got.at(-1).kind, "shop");
  for (const x of got) assert.ok(filterShops(shops, { q: x.text }).length, x.text);
  assert.deepEqual(suggest(list, "t"), [], "one letter is too few");
  assert.ok(!suggest(list, "tomato").some((x) => x.text === "Tomato"), "what is typed already is not offered");
  assert.deepEqual(suggest(list, "omato"), [], "only the beginning of words");
  assert.deepEqual(suggest(suggestable(shops, { under: 10 }), "tom"), []);
  assert.ok(suggest(suggestable([...shops, ...shops]), "bopal".slice(0, 3)).some((x) => x.kind === "area"));
});
