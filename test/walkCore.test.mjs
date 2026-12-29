import test from "node:test";
import assert from "node:assert/strict";
import { bearingDeg, cleanLandmark, compassPoint, distanceM, walkUrl } from "../lib/walkCore.js";

const A = { lat: 23.0, lng: 72.5 };

test("bearing points the right way", () => {
  assert.equal(Math.round(bearingDeg(A, { lat: 23.01, lng: 72.5 })), 0);
  assert.equal(Math.round(bearingDeg(A, { lat: 23.0, lng: 72.51 })), 90);
  assert.equal(Math.round(bearingDeg(A, { lat: 22.99, lng: 72.5 })), 180);
  assert.equal(Math.round(bearingDeg(A, { lat: 23.0, lng: 72.49 })), 270);
  assert.equal(bearingDeg(A, null), null);
  assert.equal(bearingDeg({ lat: "x" }, A), null);
});

test("compass names", () => {
  assert.equal(compassPoint(0), "n");
  assert.equal(compassPoint(359), "n");
  assert.equal(compassPoint(45), "ne");
  assert.equal(compassPoint(200), "s");
  assert.equal(compassPoint(-90), "w");
  assert.equal(compassPoint(null), null);
});

test("distance in metres", () => {
  const m = distanceM(A, { lat: 23.001, lng: 72.5 });
  assert.ok(m > 105 && m < 117);
  assert.equal(distanceM(A, undefined), null);
});

test("landmark line is cleaned and limited", () => {
  assert.deepEqual(cleanLandmark("  Next to   the blue  gate "), { data: "Next to the blue gate" });
  assert.deepEqual(cleanLandmark(""), { data: null });
  assert.deepEqual(cleanLandmark("   "), { data: null });
  assert.deepEqual(cleanLandmark(null), { data: null });
  assert.deepEqual(cleanLandmark("a<b>c\nd"), { data: "a b c d" });
  assert.ok(cleanLandmark("x".repeat(81)).error);
  assert.deepEqual(cleanLandmark("x".repeat(80)), { data: "x".repeat(80) });
  assert.ok(cleanLandmark(5).error);
  assert.deepEqual(cleanLandmark("पुराने मंदिर के पास"), { data: "पुराने मंदिर के पास" });
});

test("walking link", () => {
  assert.ok(walkUrl(1.5, 2.5).includes("destination=1.5,2.5") && walkUrl(1.5, 2.5).includes("travelmode=walking"));
});

test("the shop's walk extras go on the sheet only when filled", async () => {
  const { sheetShop } = await import("../lib/nearbyUi.js");
  const base = { slug: "x", name: "X", area: "A", lat: 1, lng: 2 };
  const plain = sheetShop(base);
  assert.equal("landmark" in plain, false);
  assert.equal("entranceUrl" in plain, false);
  assert.equal("going" in plain, false);
  const full = sheetShop({ ...base, landmark: "L", entranceUrl: "u", hours: { o: "09:00", c: "21:00" }, going: 5 }, 0.4);
  assert.equal(full.landmark, "L");
  assert.equal(full.entranceUrl, "u");
  assert.equal(full.going, 5);
  assert.equal(full.distanceKm, 0.4);
});

test("arrivals are no longer counted, but earlier ones still add up", async () => {
  const { DEAL_KINDS } = await import("../lib/dealsCore.js");
  assert.deepEqual(DEAL_KINDS, ["open", "directions", "call"]);
  const { shopTotals } = await import("../lib/goingCore.js");
  assert.deepEqual(shopTotals([{ shopId: "a", kind: "arrived", n: 2 }, { shopId: "a", kind: "directions", n: 3 }]), [{ shopId: "a", open: 0, directions: 3, call: 0, arrived: 2 }]);
});
