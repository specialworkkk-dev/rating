import test from "node:test";
import assert from "node:assert/strict";
import { addRecent, cleanDeal, freshEntry, liveRecent, removeRecent, RECENT_MAX } from "../lib/recentCore.js";

const NOW = Date.UTC(2026, 0, 10, 12);
const shop = (n) => ({ slug: `s${n}`, name: `Shop ${n}`, area: "A", lat: 1, lng: 2, phone: "123" });
const deal = (id, end = new Date(NOW + 86400e3).toISOString()) => ({ id, name: `P${id}`, newPrice: 10, oldPrice: 20, percent: 50, endsAt: end });

test("newest first, one entry per shop, at most three", () => {
  let l = [];
  for (const n of [1, 2, 3, 4]) l = addRecent(l, shop(n), deal(String(n)), NOW + n);
  assert.equal(l.length, RECENT_MAX);
  assert.deepEqual(l.map((e) => e.shop.slug), ["s4", "s3", "s2"]);
  l = addRecent(l, shop(2), deal("22"), NOW + 9);
  assert.deepEqual(l.map((e) => e.shop.slug), ["s2", "s4", "s3"]);
  assert.equal(l[0].deal.id, "22");
});

test("heading to the shop again without a product keeps the earlier product", () => {
  let l = addRecent([], shop(1), deal("1"), NOW);
  l = addRecent(l, shop(1), null, NOW + 5);
  assert.equal(l.length, 1);
  assert.equal(l[0].deal.id, "1");
});

test("bad input is ignored", () => {
  assert.deepEqual(addRecent([], { name: "x" }, null), []);
  assert.equal(cleanDeal({ id: 5 }), null);
  assert.equal(addRecent("junk", shop(1), null, NOW).length, 1);
});

test("old entries and ended products drop out", () => {
  const l = [
    { shop: shop(1), deal: deal("1"), at: NOW - 3600e3 },
    { shop: shop(2), deal: deal("2", new Date(NOW - 1000).toISOString()), at: NOW - 3600e3 },
    { shop: shop(3), deal: deal("3"), at: NOW - 25 * 3600e3 },
    { shop: shop(4), deal: null, at: NOW + 3600e3 * 5 },
  ];
  const out = liveRecent(l, NOW);
  assert.deepEqual(out.map((e) => e.shop.slug), ["s1", "s2"]);
  assert.equal(out[1].deal, null); // product ended, shop stays
});

test("remove one", () => {
  const l = addRecent(addRecent([], shop(1), null, NOW), shop(2), null, NOW + 1);
  assert.deepEqual(removeRecent(l, "s1").map((e) => e.shop.slug), ["s2"]);
});

test("fresh product from the loaded list; ended when it is gone; saved copy when the shop isn't loaded", () => {
  const e = { shop: shop(1), deal: deal("1"), at: NOW };
  const liveShop = { ...shop(1), distanceKm: 0.3, deals: [{ ...deal("1"), newPrice: 8 }] };
  const a = freshEntry(e, [liveShop]);
  assert.equal(a.deal.newPrice, 8);
  assert.equal(a.ended, false);
  assert.equal(a.shop.distanceKm, 0.3);
  const b = freshEntry(e, [{ ...liveShop, deals: [deal("9")] }]);
  assert.equal(b.deal, null);
  assert.equal(b.ended, true);
  const c = freshEntry(e, [{ ...shop(7), deals: [] }]);
  assert.equal(c.deal.id, "1");
  assert.equal(c.ended, false);
  assert.equal(freshEntry(e, null).deal.id, "1");
});
