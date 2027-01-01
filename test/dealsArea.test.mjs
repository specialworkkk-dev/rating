import assert from "node:assert/strict";
import test from "node:test";
import { matchesQuery } from "../lib/dealsCore.js";
import { boxAround, cellCenter, cellKey, cellOf, nearestFirst, parseCell, searchable, searchWord } from "../lib/dealsArea.js";
import { distanceKm } from "../lib/dealsCore.js";

test("a position belongs to one square, and the square's middle is close by", () => {
  const bopal = { lat: 23.0338, lng: 72.4646 };
  const c = cellOf(bopal.lat, bopal.lng);
  assert.ok(c && Number.isInteger(c.cx) && Number.isInteger(c.cy));
  const mid = cellCenter(c);
  assert.ok(distanceKm(bopal, mid) < 5, "within one square");
  assert.deepEqual(cellOf(mid.lat, mid.lng), c, "the middle is in its own square");
});

test("two neighbours in the same street share a square; far places do not", () => {
  assert.deepEqual(cellOf(23.0338, 72.4646), cellOf(23.0341, 72.4650));
  assert.notDeepEqual(cellOf(23.0338, 72.4646), cellOf(23.1, 72.6));
});

test("squares at the edges of the map still work, and nonsense is refused", () => {
  assert.ok(cellOf(90, 180));
  assert.ok(cellOf(-90, -180));
  for (const [a, b] of [[91, 0], [0, 181], [NaN, 1], [1, Infinity], [null, 5]]) assert.equal(cellOf(a, b), null, `${a},${b}`);
});

test("the square's name round-trips and only real names are accepted", () => {
  const c = cellOf(23.03, 72.46);
  assert.deepEqual(parseCell(cellKey(c)), c);
  for (const bad of ["", "1", "1_", "a_b", "-1_2", "1_2_3", "99999_1", "1_99999", "7200_1", "1_3600", " 1_2", null, 5, "1_2\n"]) assert.equal(parseCell(bad), null, String(bad));
  assert.deepEqual(parseCell("7199_3599"), { cx: 7199, cy: 3599 });
});

test("nearest shops come first, ties by name", () => {
  const center = { lat: 23, lng: 72 };
  const s = [{ name: "Far", lat: 23.5, lng: 72 }, { name: "B", lat: 23.01, lng: 72 }, { name: "A", lat: 23.01, lng: 72 }, { name: "Near", lat: 23.001, lng: 72 }];
  assert.deepEqual(nearestFirst(s, center).map((x) => x.name), ["Near", "A", "B", "Far"]);
});

test("the search box is wider in longitude than in latitude away from the equator", () => {
  const b = boxAround({ lat: 60, lng: 10 }, 1);
  assert.ok(b.lngMax - b.lngMin > b.latMax - b.latMin);
  const e = boxAround({ lat: 0, lng: 0 }, 1);
  assert.ok(Math.abs(e.lngMax - e.lngMin - (e.latMax - e.latMin)) < 1e-9);
  assert.ok(Number.isFinite(boxAround({ lat: 90, lng: 0 }, 1).lngMax), "poles don't blow up");
});

test("a search word is escaped for the database and the longest word is used", () => {
  assert.equal(searchWord("milk dairy"), "dairy");
  assert.equal(searchWord("a.b*"), "a\\.b\\*");
  assert.equal(searchWord("   "), null);
  assert.equal(searchWord(null), null);
  assert.ok(searchWord("x".repeat(200)).length <= 40);
  assert.doesNotThrow(() => new RegExp(searchWord("a".repeat(39) + ".com"))); // cutting must never leave half an escape
});

test("a search needs two characters (Hindi and Gujarati letters count once)", () => {
  assert.equal(searchable("a"), false);
  assert.equal(searchable(" a "), false);
  assert.equal(searchable("ab"), true);
  assert.equal(searchable("दू"), true);
  assert.equal(searchable("दू".slice(0, 1)), false);
  assert.equal(searchable(undefined), false);
});

test("a search finds a name whichever way its digits and dotted letters were typed", () => {
  const db = (q, name) => new RegExp(searchWord(q), "i").test(name);
  for (const [q, name] of [["५००", "500 ml"], ["500", "५०० ml"], ["૫૦૦", "500 ml"], ["सब्जी", "ताज़ी सब्\u091c\u093cी"], ["सब्\u095bी", "सब्जी"], ["सब्\u091c\u093cी", "सब्\u095bी"], ["पेड़", "पेड़"]]) {
    assert.ok(db(q, name), `database: ${q} / ${name}`);
    assert.ok(matchesQuery(q, name), `phone: ${q} / ${name}`);
  }
  assert.ok(!db("500", "250 ml"));
});

test("a list cut at a number of shops: how far around the customer it is sure to be whole", async () => {
  const { sureKm } = await import("../lib/dealsArea.js");
  const center = { lat: 23.025, lng: 72.525 };
  const shops = [{ lat: 23.025, lng: 72.53 }, { lat: 23.045, lng: 72.525 }]; // the farthest is 2.2 km from the centre
  assert.ok(Math.abs(sureKm(shops, center, center) - 2.22) < 0.05);
  assert.ok(sureKm(shops, center, { lat: 23.049, lng: 72.549 }) < 0, "at the corner of the square: nothing is sure");
});
