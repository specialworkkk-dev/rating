import assert from "node:assert/strict";
import test from "node:test";
import { betterReading, findPlace, keptPlace, tellsNothing } from "../lib/placeCore.js";
import { fmtAccT, NB } from "../lib/nearbyLang.js";

const pos = (latitude, accuracy, x = {}) => ({ coords: { latitude, longitude: 72.5, accuracy, ...x } });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function phone() {
  const g = { cleared: 0, getCurrentPosition: (ok, no, o) => Object.assign(g, { quick: ok, quickNo: no, quickOpt: o }), watchPosition: (ok, no, o) => (Object.assign(g, { gps: ok, gpsNo: no, gpsOpt: o }), 0), clearWatch: () => g.cleared++ };
  return g;
}
function start(g, o = {}) {
  const log = [];
  const stop = findPlace(g, { waitMs: 30, onFirst: (r) => log.push(["first", r.lat]), onDone: (r) => log.push(["done", r.lat]), onFail: (c) => log.push(["fail", c]), ...o });
  return { log, stop };
}

test("quick answer first, then the exact one, and the GPS is switched off", async () => {
  const g = phone();
  const { log } = start(g);
  g.quick(pos(1, 800));
  g.gps(pos(2, 60));
  g.gps(pos(3, 9));
  g.gps(pos(4, 5));
  await wait(50);
  assert.deepEqual(log, [["first", 1], ["done", 3]]);
  assert.equal(g.cleared, 1);
  assert.equal(g.gpsOpt.enableHighAccuracy, true);
  assert.equal(g.gpsOpt.maximumAge, 0);
  assert.equal(g.quickOpt.maximumAge, 0);
});

test("never good: the best one after the wait, not the last one", async () => {
  const g = phone();
  const { log } = start(g);
  g.gps(pos(1, 200));
  g.gps(pos(2, 40));
  g.quick(pos(3, 900));
  assert.equal(log.length, 1);
  await wait(50);
  assert.deepEqual(log, [["first", 1], ["done", 2]]);
});

test("one way failing is not a failure; both are", () => {
  const g = phone();
  const a = start(g);
  g.gpsNo({ code: 3 });
  assert.deepEqual(a.log, []);
  g.quick(pos(1, 500));
  assert.deepEqual(a.log, [["first", 1]]);
  g.quickNo({ code: 2 });
  assert.deepEqual(a.log, [["first", 1], ["done", 1]]);
  const b = start(g);
  g.quickNo({ code: 3 });
  g.gpsNo({ code: 2 });
  assert.deepEqual(b.log, [["fail", 2]]);
});

test("not allowed is said once; stopped says nothing", async () => {
  const g = phone();
  const a = start(g);
  g.quickNo({ code: 1 });
  g.gpsNo({ code: 1 });
  assert.deepEqual(a.log, [["fail", 1]]);
  const b = start(g);
  g.quick(pos(1, 500));
  b.stop();
  g.gps(pos(2, 5));
  await wait(50);
  assert.deepEqual(b.log, [["first", 1]]);
});

test("an answer given at once leaves no GPS running", () => {
  const g = phone();
  g.watchPosition = (ok) => (ok(pos(5, 4)), 7);
  const { log } = start(g);
  assert.deepEqual(log, [["done", 5]]);
  assert.equal(g.cleared, 1);
});

test("nonsense is ignored, a missing accuracy counts as the worst", async () => {
  const g = phone();
  const { log } = start(g);
  g.gps(pos(NaN, 5));
  g.gps(pos(1, undefined));
  g.gps(pos(2, 3000));
  await wait(50);
  assert.deepEqual(log, [["first", 1], ["done", 2]]);
});

test("on the move, an older exact reading gives way", () => {
  const old = { acc: 20, at: 0 };
  assert.equal(betterReading(old, { acc: 30, at: 5000, speed: null }), false);
  assert.equal(betterReading(old, { acc: 30, at: 5000, speed: 10 }), true);
});

test("a rough reading around a known place does not replace it", () => {
  assert.equal(tellsNothing({ acc: 10 }, { acc: 1500 }, 900), true);
  assert.equal(tellsNothing({ acc: 10 }, { acc: 1500 }, 9000), false);
  assert.equal(tellsNothing({ acc: 2000 }, { acc: 500 }, 300), false);
  assert.equal(tellsNothing({}, { acc: 20 }, 10), false); // an old copy, rounded to 100 m
});

test("the copy on the phone is about 10 m exact", () => {
  assert.deepEqual(keptPlace({ lat: 23.03056, lng: 72.53044, acc: 12.4 }, 1, 2), { lat: 23.0306, lng: 72.5304, at: 1, seen: 2, acc: 12 });
  assert.equal("acc" in keptPlace({ lat: 1, lng: 2 }, 1, 2), false);
});

test("how exact, in words", () => {
  assert.deepEqual([0, 12, 62, 140, 980, 1510, 24000].map((m) => fmtAccT(NB.en, m)), ["5 m", "15 m", "65 m", "150 m", "1 km", "1.6 km", "24 km"]);
});

test("a phone that never answers: given up, GPS off, a late answer ignored", async () => {
  const g = phone();
  const { log } = start(g, { giveUpMs: 20 });
  await wait(40);
  g.gps(pos(1, 5));
  assert.deepEqual(log, [["fail", 3]]);
  assert.equal(g.cleared, 1);
});

test("giving up does not cut short a search that has an answer", async () => {
  const g = phone();
  const { log } = start(g, { giveUpMs: 20, waitMs: 50 });
  g.quick(pos(1, 500));
  await wait(35);
  g.gps(pos(2, 5));
  assert.deepEqual(log, [["first", 1], ["done", 2]]);
});

test("a place that was only held on to says so", () => {
  assert.equal(keptPlace({ lat: 1, lng: 2, acc: 9, held: true }, 1, 2).held, true);
});
