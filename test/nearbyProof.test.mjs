import test from "node:test";
import assert from "node:assert/strict";
import { MIN_GOING, MIN_POPULAR, proofFields } from "../lib/nearbyProof.js";
import { MIN_NEAR, todaysPick, WALK_KM, walkMinutes } from "../lib/nearbyUi.js";

test("proofFields: nothing is said until the number is big enough", () => {
  assert.deepEqual(proofFields(0, 0), {});
  assert.deepEqual(proofFields(MIN_GOING - 1, 0), {});
  assert.deepEqual(proofFields(MIN_GOING, 0), { going: MIN_GOING });
  assert.deepEqual(proofFields(2, 3), { popular: true }); // 5 together is popular, 2 alone is not worth a line
  assert.deepEqual(proofFields(14, 1), { going: 14, popular: true });
  assert.equal(MIN_POPULAR, 5);
  assert.deepEqual(proofFields(undefined, null), {});
});

test("walking time and the 5-minute radius", () => {
  assert.equal(WALK_KM, 0.4);
  assert.equal(walkMinutes(0.3), 4);
  assert.equal(walkMinutes(0.01), 1);
  assert.equal(walkMinutes(1.2), 15);
  assert.equal(MIN_NEAR, 3);
});

const NOW = new Date("2026-03-10T11:00:00+05:30"); // Tuesday, 11:00
const deal = (name, endsOn, percent = 10) => ({ id: name, name, percent, endsAt: new Date(`${endsOn}T23:59:59.999+05:30`).toISOString() });
const shop = (name, km, deals, hours = null) => ({ slug: name, name, distanceKm: km, deals, hours, bestPercent: 0 });

test("todaysPick: a close shop with a deal ending today beats a closer one without", () => {
  const p = todaysPick([shop("a", 0.2, [deal("late", "2026-03-20", 50)]), shop("b", 0.9, [deal("today", "2026-03-10", 20)])], NOW);
  assert.equal(p.shop.slug, "b");
  assert.equal(p.reason, "ending");
  assert.equal(p.deal.name, "today");
});

test("todaysPick: skips closed shops; with nothing ending it takes the nearest shop's biggest discount", () => {
  const closed = { o: "20:00", c: "22:00", x: null }; // opens at 8 PM: closed at 11 AM
  const p = todaysPick([shop("near", 0.1, [deal("x", "2026-03-20")], closed), shop("far", 0.8, [deal("small", "2026-03-20", 5), deal("big", "2026-03-20", 40)])], NOW);
  assert.equal(p.shop.slug, "far");
  assert.equal(p.deal.name, "big");
  assert.equal(p.reason, "near");
});

test("todaysPick: a shop beyond 1.5 km is not 'ending'; no distance or no shops gives nothing", () => {
  const p = todaysPick([shop("far", 3, [deal("today", "2026-03-10")]), shop("close", 1, [deal("later", "2026-03-30")])], NOW);
  assert.equal(p.shop.slug, "close");
  assert.equal(p.reason, "near");
  assert.equal(todaysPick([], NOW), null);
  assert.equal(todaysPick([{ slug: "x", name: "x", distanceKm: null, deals: [deal("a", "2026-03-10")] }], NOW), null);
});
