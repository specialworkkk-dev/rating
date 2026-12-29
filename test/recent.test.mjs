import test from "node:test";
import assert from "node:assert/strict";
import { addRecent, cleanDeal, dropGone, freshEntry, goneFrom, liveRecent, removeRecent, RECENT_MAX } from "../lib/recentCore.js";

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
  const a = freshEntry(e, [liveShop], undefined, NOW);
  assert.equal(a.deal.newPrice, 8);
  assert.equal(a.ended, false);
  assert.equal(a.shop.distanceKm, 0.3);
  const b = freshEntry(e, [{ ...liveShop, deals: [deal("9")] }], undefined, NOW);
  assert.equal(b.deal, null);
  assert.equal(b.ended, true);
  const c = freshEntry(e, [{ ...shop(7), deals: [] }], undefined, NOW);
  assert.equal(c.deal.id, "1");
  assert.equal(c.ended, false);
  assert.equal(freshEntry(e, null, undefined, NOW).deal.id, "1");
});

test("a product is gone only when a list newer than the last sight of it proves so", () => {
  const listed = (deals, more = {}) => ({ ...shop(1), deals, ...more });
  const list = (shops, at, every = false) => ({ shops, at, every });
  assert.equal(goneFrom([list([listed([deal("9")])], NOW)], "s1", "1", NOW - 1), true);
  assert.equal(goneFrom([list([listed([deal("9")])], NOW)], "s1", "1", NOW + 1), false); // the list is older than the save
  assert.equal(goneFrom([list([listed([deal("9")], { total: 30 })], NOW)], "s1", "1", NOW - 1), false); // only some of its products
  assert.equal(goneFrom([list([shop(2)], NOW)], "s1", "1", NOW - 1), false); // the shop is simply farther away
  assert.equal(goneFrom([list([shop(2)], NOW, true)], "s1", "1", NOW - 1), true); // every shop is here, this one is not
  assert.equal(goneFrom([list([listed([])], NOW), list([listed([deal("1")])], NOW + 5)], "s1", "1", NOW - 1), false); // the newer list has it
  assert.equal(goneFrom([], "s1", "1"), false);
});

test("heading back: a removed or ended product is not kept", () => {
  const e = { shop: shop(1), deal: deal("1"), at: NOW };
  const every = (at) => [{ shops: [], at, every: true }];
  assert.equal(freshEntry(e, [], every(NOW + 1), NOW).ended, true);
  assert.equal(freshEntry(e, [], every(NOW - 1), NOW).deal.id, "1");
  assert.equal(freshEntry(e, [], [], NOW + 2 * 86400e3).ended, true);
  const l = [e, { shop: shop(2), deal: deal("2"), at: NOW }];
  assert.deepEqual(dropGone(l, "s1", ["5"]).map((x) => x.deal?.id ?? null), [null, "2"]);
  assert.equal(dropGone(l, "s1", ["1"])[0], e);
});
