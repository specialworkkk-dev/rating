import assert from "node:assert/strict";
import test from "node:test";
import { liveOnly, packSnapshot, readSnapshot } from "../lib/nearbySnapshot.js";

const NOW = Date.parse("2026-06-10T10:00:00Z");
const deal = (id, endsAt, percent = 10) => ({ id, endsAt, percent });
const shop = (slug, deals) => ({ slug, bestPercent: Math.max(...deals.map((d) => d.percent)), deals });

test("liveOnly drops ended products and empty shops and recomputes the best discount", () => {
  const a = shop("a", [deal(1, "2026-06-11T00:00:00Z", 20), deal(2, "2026-06-09T00:00:00Z", 60)]);
  const b = shop("b", [deal(3, "2026-06-09T00:00:00Z")]);
  const r = liveOnly([a, b], NOW);
  assert.equal(r.length, 1);
  assert.equal(r[0].deals.length, 1);
  assert.equal(r[0].bestPercent, 20);
});

test("liveOnly keeps untouched shops as they are", () => {
  const a = shop("a", [deal(1, "2026-06-11T00:00:00Z")]);
  assert.equal(liveOnly([a], NOW)[0], a);
});

test("a fresh snapshot comes back, an old one does not", () => {
  const shops = [shop("a", [deal(1, "2026-06-12T00:00:00Z")])];
  const text = packSnapshot(shops, NOW);
  assert.equal(readSnapshot(text, NOW + 3600e3).length, 1);
  assert.equal(readSnapshot(text, NOW + 13 * 3600e3), null);
});

test("a snapshot dated in the future, broken or empty is ignored", () => {
  assert.equal(readSnapshot(JSON.stringify({ at: NOW + 3600e3, shops: [shop("a", [deal(1, "2026-06-12T00:00:00Z")])] }), NOW), null);
  assert.equal(readSnapshot("{not json", NOW), null);
  assert.equal(readSnapshot(null, NOW), null);
  assert.equal(readSnapshot(JSON.stringify({ at: NOW, shops: [] }), NOW), null);
});

test("a list that is too big to keep is not stored", () => {
  const big = Array.from({ length: 8000 }, (_, i) => shop("s" + i, [deal(i, "2026-06-12T00:00:00Z")]));
  assert.equal(packSnapshot(big, NOW), null);
});
