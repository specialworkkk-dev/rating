import assert from "node:assert/strict";
import test from "node:test";
import { emptyTaste, istDayNum, learn, loadTaste, markSeen, packTaste, pickForFeed, rankFeed, TASTE_CHARS, trimCards } from "../lib/feedCore.js";
import { CODES, isCode, priceCode, shownCount, shownShare, sumCounts, timeCode } from "../lib/insightsCore.js";
import { cleanEvent, parseBeacon } from "../lib/nearbyEventsCore.js";
import { categoryCounts, filterShops, pickStrips } from "../lib/nearbyUi.js";
import { liveOnly, packSnapshot } from "../lib/nearbySnapshot.js";
import { freshEntry } from "../lib/recentCore.js";

const NOW = Date.UTC(2026, 0, 10, 6); // 11:30 India
const TODAY = istDayNum(NOW);
const DAY = 86_400_000;
const iso = (days) => new Date(NOW + days * DAY).toISOString();
const deal = (id, over = {}) => ({ id, name: id, imageUrl: "x.jpg", newPrice: 80, oldPrice: 100, percent: 20, category: "grocery", addedAt: iso(-10), endsAt: iso(5), ...over });
const shop = (slug, n, over = {}, d = {}) => ({ slug, name: slug, area: "A", lat: 1, lng: 2, distanceKm: null, deals: Array.from({ length: n }, (_, i) => deal(`${slug}-${String(i).padStart(2, "0")}`, d)), ...over });
const rank = (shops, p = emptyTaste(TODAY), o = {}) => rankFeed(shops, p, { now: NOW, ...o });
const seeds = (n) => Array.from({ length: n }, (_, i) => emptyTaste(TODAY, i + 1));

test("the same shops give the same order, and every product comes exactly once", () => {
  const shops = [shop("a", 4), shop("b", 3), shop("c", 2)];
  const one = rank(shops).map((d) => d.id);
  assert.deepEqual(one, rank(shops).map((d) => d.id));
  assert.equal(new Set(one).size, 9);
  assert.equal(one.length, 9);
});

test("a shop with 50 products gets no more turns than a lari with 5", () => {
  const shops = [shop("big", 50), ...Array.from({ length: 9 }, (_, i) => shop(`lari${i}`, 5))];
  for (const p of seeds(100)) {
    const out = rank(shops, p);
    assert.equal(out.length, 55); // 10 of the big shop + 5 × 9
    assert.equal(new Set(out.slice(0, 10).map((d) => d.shop.slug)).size, 10);
    assert.ok(out.slice(0, 30).filter((d) => d.shop.slug === "big").length <= 3);
  }
});

test("a shop never sits next to itself while there are others, and nothing is lost when there are few", () => {
  const out = rank([shop("a", 10), shop("b", 10), shop("c", 10), shop("d", 10)]);
  for (let i = 0; i < 24; i++) assert.equal(new Set(out.slice(i, i + 4).map((d) => d.shop.slug)).size, 4);
  for (const n of [0, 1, 2, 3]) assert.equal(rank(Array.from({ length: n }, (_, i) => shop(`s${i}`, 3))).length, n * 3);
});

test("equal shops take turns at the top from day to day and phone to phone", () => {
  const shops = Array.from({ length: 10 }, (_, i) => shop(`shop-${i}`, 3));
  const firsts = new Map();
  for (const p of seeds(1000)) {
    const f = rank(shops, p)[0].shop.slug;
    firsts.set(f, (firsts.get(f) || 0) + 1);
  }
  for (const s of shops) assert.ok(firsts.get(s.slug) >= 60 && firsts.get(s.slug) <= 160, `${s.slug}: ${firsts.get(s.slug)}`);
});

test("a shop next door comes before one far away", () => {
  const shops = [shop("near", 3, { distanceKm: 0.2 }), shop("far", 3, { distanceKm: 5 })];
  const first = seeds(100).filter((p) => rank(shops, p)[0].shop.slug === "near").length;
  assert.ok(first >= 90, String(first));
});

test("what a customer looks at moves up, without pushing everything else away", () => {
  const shops = [...Array.from({ length: 6 }, (_, i) => shop(`g${i}`, 4)), ...Array.from({ length: 6 }, (_, i) => shop(`f${i}`, 4, {}, { category: "fashion" }))];
  const fashion = (list) => list.slice(0, 8).filter((d) => d.category === "fashion").length;
  let cold = 0;
  let warm = 0;
  for (const base of seeds(100)) {
    cold += fashion(rank(shops, base));
    const liked = { ...base, c: { fashion: 12 }, s: { f0: 6, f1: 6, f2: 6 } };
    const out = rank(shops, liked);
    warm += fashion(out);
    assert.ok(out.slice(0, 8).filter((d) => d.category === "grocery").length >= 2);
  }
  assert.ok(warm / 100 >= cold / 100 + 1, `${cold / 100} -> ${warm / 100}`);
});

test("an open shop comes before a closed one, and the closed one is still there", () => {
  const closed = { o: "20:00", c: "21:00", x: null }; // NOW is 11:30 in India
  const out = rank([shop("shut", 2, { hours: closed }), shop("open", 2)]);
  assert.equal(out[0].shop.slug, "open");
  assert.equal(out.length, 4);
});

test("a product passed over on several days stops leading its shop; an opened one stays", () => {
  const s = shop("a", 2);
  s.deals[0] = deal("a-lead", { percent: 50 });
  s.deals[1] = deal("a-next", { percent: 30 });
  assert.equal(rank([s])[0].id, "a-lead");
  let p = emptyTaste(TODAY);
  for (const day of [TODAY - 3, TODAY - 2, TODAY - 1]) p = markSeen(p, "a-lead", day);
  assert.equal(rank([s], p)[0].id, "a-next");
  assert.equal(rank([s], learn(p, "open", { id: "a-lead", slug: "a", cat: "grocery" }, TODAY))[0].id, "a-lead");
  assert.equal(rank([s], markSeen(emptyTaste(TODAY), "a-lead", TODAY))[0].id, "a-lead"); // seen today changes nothing today
});

test("sort chips order by what they say, still at most ten from one shop", () => {
  const shops = [shop("a", 30, {}, { percent: 60 }), shop("b", 2, {}, { percent: 10 })];
  const out = rank(shops, emptyTaste(TODAY), { sort: "top" });
  assert.equal(out.length, 12);
  assert.equal(out[0].shop.slug, "a");
  assert.equal(rank(shops, emptyTaste(TODAY), { cap: Infinity }).length, 32); // a search shows every match
});

test("what has been on screen stays where it is when the list changes", () => {
  const shops = [shop("a", 6), shop("b", 6), shop("c", 6)];
  const first = rank(shops);
  const prefix = first.slice(0, 6);
  const later = rank([...shops, shop("d", 6, { distanceKm: 0.1 })], emptyTaste(TODAY, 9), { prefix });
  assert.deepEqual(later.slice(0, 6).map((d) => d.id), prefix.map((d) => d.id));
  assert.equal(new Set(later.map((d) => d.id)).size, later.length);
  assert.equal(later.length, 24);
});

test("the phone's memory: once a day each, capped, fading, and no health", () => {
  let p = emptyTaste(TODAY);
  const about = { id: "d1", slug: "raju", cat: "food" };
  p = learn(p, "save", about, TODAY);
  assert.equal(learn(p, "save", about, TODAY), p); // the same thing again: nothing
  for (let i = 0; i < 20; i++) p = learn(p, "save", { id: `x${i}`, slug: "raju", cat: "food" }, TODAY);
  assert.equal(p.c.food, 10);
  assert.equal(p.s.raju, 10);
  assert.deepEqual(learn(emptyTaste(TODAY), "save", { id: "m", slug: "medico", cat: "health" }, TODAY), emptyTaste(TODAY));
  assert.equal(learn(emptyTaste(TODAY), "unsave", about, TODAY).c.food, undefined);
  assert.equal(learn(learn(emptyTaste(TODAY), "save", about, TODAY), "unsave", about, TODAY).c.food, 0);
  assert.equal(loadTaste(packTaste(p), TODAY + 14).c.food, 5);
  assert.deepEqual(loadTaste(packTaste(p), TODAY + 61).c, {});
  for (const bad of [null, "", "{", "[]", '{"v":2}', '{"v":1,"day":1,"c":5}']) assert.deepEqual(loadTaste(bad, TODAY), emptyTaste(TODAY));
  assert.equal(learn(emptyTaste(TODAY), "page", { slug: "constructor" }, TODAY).s.constructor, 1); // a shop may be called anything
});

test("the phone's memory stays small whatever happens", () => {
  let p = emptyTaste(TODAY);
  const actions = ["open", "page", "cat", "save", "share", "go", "goProduct"];
  for (let i = 0; i < 4000; i++) p = learn(p, actions[i % actions.length], { id: `id${i}`.padEnd(24, "0"), slug: `shop-with-a-rather-long-link-name-${i}`, cat: "food" }, TODAY + Math.floor(i / 40));
  for (let i = 0; i < 2000; i++) p = markSeen(p, `${i}`.padStart(24, "a"), TODAY + 100);
  const text = packTaste(p);
  assert.ok(text.length <= TASTE_CHARS, String(text.length));
  assert.ok(Object.keys(loadTaste(text, TODAY + 100).seen).length > 0);
});

test("a big shop sends ten: its newest, its best discount, what ends first, and the rest by turns", () => {
  const deals = Array.from({ length: 50 }, (_, i) => deal(`d${String(i).padStart(2, "0")}`, { addedAt: iso(-i), percent: 10, endsAt: iso(20) }));
  deals[40] = deal("d40", { addedAt: iso(-40), percent: 70, endsAt: iso(20) });
  deals[45] = deal("d45", { addedAt: iso(-45), percent: 10, endsAt: iso(0) });
  const sent = pickForFeed(deals, TODAY).map((d) => d.id);
  assert.equal(sent.length, 10);
  for (const id of ["d00", "d01", "d02", "d40", "d45"]) assert.ok(sent.includes(id), id);
  assert.deepEqual(sent, pickForFeed(deals, TODAY).map((d) => d.id));
  const ever = new Set();
  for (let day = 0; day < 21; day++) for (const d of pickForFeed(deals, TODAY + day)) ever.add(d.id);
  assert.equal(ever.size, 50);
  assert.equal(pickForFeed(deals.slice(0, 8), TODAY).length, 8);
});

test("a shortened list still counts and finds everything it should", () => {
  const big = shop("big", 25, {}, { endsAt: iso(0), addedAt: iso(0) });
  big.deals[24] = deal("big-shoe", { category: "fashion", endsAt: iso(0), addedAt: iso(0) });
  const [card] = trimCards([big], NOW);
  assert.equal(card.total, 25);
  assert.equal(card.deals.length, 10);
  const counts = Object.fromEntries(categoryCounts([card]).map((c) => [c.id, c.n]));
  assert.deepEqual(counts, { grocery: 24, fashion: 1 });
  const strips = pickStrips([card], new Date(NOW));
  assert.equal(strips.endingToday, 10); // the tiles count what tapping them can list
  assert.equal(strips.newToday, 10);
  assert.equal(filterShops([card], { q: "big-0" })[0].total, undefined); // only what matched is counted
  assert.equal(filterShops([card])[0].total, 25);
  const ended = { ...card, deals: card.deals.map((d, i) => (i ? d : { ...d, endsAt: iso(-1) })) };
  assert.equal(liveOnly([ended], NOW)[0].total, 24);
  assert.equal(trimCards([shop("small", 8)], NOW)[0].total, undefined);
});

test("a product missing from a shortened list is not called ended", () => {
  const entry = { shop: { slug: "big", name: "big" }, deal: { id: "gone", name: "x" } };
  assert.equal(freshEntry(entry, [{ slug: "big", name: "big", total: 30, deals: [deal("a")] }]).ended, false);
  assert.equal(freshEntry(entry, [{ slug: "big", name: "big", deals: [deal("a")] }]).ended, true);
});

test("a list too big for the phone is shortened, not dropped", () => {
  const shops = Array.from({ length: 300 }, (_, i) => shop(`s${i}`, 10, {}, { name: "a product with a longer name", imageUrl: `https://pub.r2.dev/deals/${"a".repeat(24)}/1700000000000-abcdef12-t.webp` }));
  assert.equal(packSnapshot(shops, NOW), null);
  const text = packSnapshot(shops, NOW, { shorten: true });
  assert.ok(text && text.length <= 400_000);
  assert.ok(JSON.parse(text).shops.length > 50);
});

test("only the fixed codes are counted, never free text or an id", () => {
  assert.deepEqual(cleanEvent(["n", "vis_new"]), ["n", "vis_new"]);
  assert.equal(cleanEvent(["n", "9876543210"]), null);
  assert.equal(cleanEvent(["n", "cat_secret"]), null);
  assert.equal(cleanEvent(["n", "__proto__"]), null);
  assert.equal(parseBeacon({ e: [["n", "t_am"], ["n", "t_am"], ["n", "nope"]] }).events.length, 1);
  assert.ok(CODES.every((c) => /^[a-z0-9_]+$/.test(c) && isCode(c)));
  assert.equal(priceCode(49), "pr_lt50");
  assert.equal(priceCode(1000), "pr_1000");
  assert.equal(priceCode(undefined), null);
  assert.equal(timeCode(NOW), "t_noon"); // 11:30 India
  assert.equal(sumCounts([{ n: { vis_new: 2, junk: 9 } }, { n: { vis_new: 3 } }]).vis_new, 5);
  assert.equal(shownCount(3), "under 10");
  assert.equal(shownShare(50, 99), "");
  assert.equal(shownShare(50, 200), "25%");
});

test("1,500 products are ordered quickly", () => {
  const shops = Array.from({ length: 150 }, (_, i) => shop(`s${i}`, 10, { distanceKm: (i % 30) / 10 }, { category: ["grocery", "fashion", "food"][i % 3] }));
  const p = { ...emptyTaste(TODAY, 3), c: { food: 5 } };
  rank(shops, p);
  const t = performance.now();
  rank(shops, p);
  assert.ok(performance.now() - t < 200);
});
