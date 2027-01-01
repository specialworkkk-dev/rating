import assert from "node:assert/strict";
import test from "node:test";
import { categoryCounts, endsIn, filterShops, flattenDeals, isNew, pickStrips, savings, shareText, sortShops, toggleId } from "../lib/nearbyUi.js";

const now = new Date("2026-12-22T11:00:00+05:30");
const at = (h) => new Date(now.getTime() + h * 3600e3).toISOString();
const d = (id, o = {}) => ({ id: String(id), name: `P${id}`, oldPrice: 100, newPrice: 80, percent: 20, category: "food", addedAt: at(-30), endsAt: at(24 * 5), ...o });
const shop = (slug, deals, o = {}) => ({ slug, name: slug.toUpperCase(), area: "Satellite", address: "", distanceKm: null, bestPercent: Math.max(...deals.map((x) => x.percent || 0)), deals, ...o });

test("time left: today is red, tomorrow amber, then days", () => {
  assert.deepEqual(endsIn("2026-12-22T18:29:59.999Z", now), { label: "Ends today", tone: "red", days: 0 }); // 23:59 IST today
  assert.equal(endsIn("2026-12-23T18:29:59.999Z", now).label, "Ends tomorrow");
  assert.equal(endsIn("2026-12-25T18:29:59.999Z", now).label, "3 days left");
  assert.equal(endsIn("2026-12-25T18:29:59.999Z", now).tone, "amber");
  assert.equal(endsIn("2026-12-28T18:29:59.999Z", now).tone, "calm");
  assert.equal(endsIn("2026-12-20T00:00:00Z", now).label, "Ends today", "already past: still the earliest label, never negative");
});

test("new = added today or yesterday (India time)", () => {
  assert.equal(isNew(at(-2), now), true);
  assert.equal(isNew("2026-12-21T05:00:00+05:30", now), true);
  assert.equal(isNew("2026-12-20T20:00:00+05:30", now), false);
  assert.equal(isNew(null, now), false);
});

test("savings only when both prices are there and the new one is lower", () => {
  assert.equal(savings({ oldPrice: 500, newPrice: 300 }), 200);
  assert.equal(savings({ oldPrice: 500, newPrice: null }), null);
  assert.equal(savings({ oldPrice: 300, newPrice: 300 }), null);
});

test("filters: search, category and a price ceiling keep only matching products", () => {
  const shops = [
    shop("a", [d(1, { category: "food", newPrice: 50, percent: 50 }), d(2, { category: "fashion", newPrice: 900, percent: 10 })]),
    shop("b", [d(3, { category: "fashion", newPrice: 400, percent: 30 })]),
  ];
  assert.equal(filterShops(shops, {}).length, 2);
  const fashion = filterShops(shops, { category: "fashion" });
  assert.deepEqual(fashion.map((s) => [s.slug, s.deals.map((x) => x.id)]), [["a", ["2"]], ["b", ["3"]]]);
  assert.equal(fashion[0].bestPercent, 10, "best discount is worked out again from what is left");
  assert.deepEqual(filterShops(shops, { under: 500 }).map((s) => [s.slug, s.deals.map((x) => x.id)]), [["a", ["1"]], ["b", ["3"]]]);
  assert.deepEqual(filterShops(shops, { q: "p3" }).map((s) => [s.slug, s.deals.map((x) => x.id)]), [["b", ["3"]]]);
  assert.deepEqual(filterShops(shops, { q: "p1" }).map((s) => [s.slug, s.deals.map((x) => x.id)]), [["a", ["1"]]], "only the product that matches");
  assert.deepEqual(filterShops(shops, { q: "satellite" }).map((s) => [s.slug, s.deals.length]), [["a", 2], ["b", 1]], "the area matches: all products stay");
  assert.deepEqual(filterShops(shops, { q: "a p2" }).map((s) => [s.slug, s.deals.map((x) => x.id)]), [["a", ["2"]]], "shop word + product word");
  assert.equal(filterShops(shops, { category: "kids" }).length, 0);
  assert.equal(filterShops(shops, { under: 10 }).length, 0);
  assert.equal(shops[0].deals.length, 2, "the input is not changed");
});

test("sorting: nearest, top discount, ending soon, newest; ties by name", () => {
  const shops = [
    shop("a", [d(1, { percent: 10, endsAt: at(100), addedAt: at(-50) })], { distanceKm: 3 }),
    shop("b", [d(2, { percent: 40, endsAt: at(10), addedAt: at(-5) })], { distanceKm: 9 }),
    shop("c", [d(3, { percent: 25, endsAt: at(50), addedAt: at(-1) })], { distanceKm: 1 }),
  ];
  const order = (k) => sortShops(shops, k).map((s) => s.slug).join("");
  assert.equal(order("near"), "cab");
  assert.equal(order("top"), "bca");
  assert.equal(order("ending"), "bca");
  assert.equal(order("newest"), "cba");
  assert.equal(sortShops([shop("z", [d(1)]), shop("m", [d(2)])], "top").map((s) => s.slug).join(""), "mz");
});

test("category counts only count products that have a category", () => {
  const shops = [shop("a", [d(1, { category: "food" }), d(2, { category: "food" }), d(3, { category: null }), d(4, { category: "kids" })])];
  assert.deepEqual(categoryCounts(shops), [{ id: "food", n: 2 }, { id: "kids", n: 1 }]);
  assert.deepEqual(categoryCounts([]), []);
});

test("home strips: ending soon, top discount, newly added", () => {
  const shops = [
    shop("a", [d(1, { percent: 10, endsAt: "2026-12-22T18:29:59.999Z" }), d(2, { percent: 60, endsAt: at(24 * 9), addedAt: at(-80) })]),
    shop("b", [d(3, { percent: 35, endsAt: at(30), addedAt: at(-3) })]),
  ];
  const s = pickStrips(shops, now);
  assert.deepEqual(s.ending.map((x) => x.id), ["1", "3"]);
  assert.deepEqual(s.top.map((x) => x.id), ["2", "3", "1"]);
  assert.deepEqual(s.fresh.map((x) => x.id), ["3", "1"]); // 1 was added yesterday: still "new"
  assert.equal(s.newToday, 2);
  assert.equal(s.endingToday, 1);
  assert.equal(s.bestPercent, 60);
  assert.equal(flattenDeals(shops)[0].shop.slug, "a");
});

test("share message and saved list", () => {
  const t = shareText(d("1", { name: "Kurti", oldPrice: 1200, newPrice: 900, percent: 25 }), { name: "Patel", area: "Naranpura" }, "https://x.in/nearby/shop/patel");
  assert.equal(t, "🏷️ 25% off Kurti for ₹900 (was ₹1,200) at Patel, Naranpura. See it: https://x.in/nearby/shop/patel");
  assert.equal(shareText({ name: "Tea", percent: null, newPrice: null, oldPrice: null }, { name: "S", area: "" }, "u"), "🏷️ Tea at S. See it: u");
  assert.deepEqual(toggleId(["a", "b"], "c"), ["c", "a", "b"]);
  assert.deepEqual(toggleId(["a", "b"], "a"), ["b"]);
  assert.deepEqual(toggleId(null, "x"), ["x"]);
  assert.deepEqual(toggleId(["a", 5, "b"], "z"), ["z", "a", "b"]);
  assert.equal(toggleId(Array.from({ length: 200 }, (_, i) => `i${i}`), "new").length, 200);
});

test("the recommended order puts daily essentials first, and the essentials strip holds only those", () => {
  const shops = [
    shop("fashion", [d(1, { category: "fashion", percent: 70 })]),
    shop("kirana", [d(2, { category: "grocery", percent: 10 }), d(3, { category: "fashion", percent: 5 })]),
    shop("sweets", [d(4, { category: "sweets", percent: 30 })]),
  ];
  assert.deepEqual(sortShops(shops, "rec").map((s) => s.slug), ["kirana", "sweets", "fashion"]);
  assert.deepEqual(pickStrips(shops, now).essentials.map((x) => x.id), ["2"]);
  assert.deepEqual(categoryCounts(shops).map((c) => c.id), ["grocery", "sweets", "fashion"]);
  assert.equal(flattenDeals(shops)[0].shop.lat, null);
});

test("the 10 km limit keeps shops up to 10 km away and drops the rest (and shops with no known distance)", async () => {
  const { withinKm, WITHIN_KM } = await import("../lib/nearbyUi.js");
  const s = (slug, distanceKm) => ({ slug, distanceKm });
  assert.equal(WITHIN_KM, 10);
  assert.deepEqual(withinKm([s("a", 0.4), s("b", 10), s("c", 10.01), s("d", 25), s("e", null), s("f", undefined)]).map((x) => x.slug), ["a", "b"]);
  assert.deepEqual(withinKm([s("a", 4), s("b", 6)], 5).map((x) => x.slug), ["a"]);
  assert.deepEqual(withinKm(null), []);
});

test("two words that are in two products of one shop: the shop stays, with both products (the server finds it too)", () => {
  const s = shop("a", [d(1, { name: "Tomato 1 kg", category: "vegetables" }), d(2, { name: "Onion" }), d(3, { name: "Lemon" })]);
  const ids = (o) => filterShops([s], o).map((x) => x.deals.map((y) => y.id));
  assert.deepEqual(ids({ q: "tomato onion" }), [["1", "2"]]);
  assert.deepEqual(ids({ q: "satellite tomato onion" }), [["1", "2"]], "a word of the shop's own text does not bring every product");
  assert.deepEqual(ids({ q: "tomato onion", category: "vegetables" }), [["1"]]);
  assert.deepEqual(ids({ q: "tomato banana" }), [], "every word must be somewhere");
  assert.deepEqual(ids({ q: "tomato 1" }), [["1"]], "one product with all the words: only that one");
});
