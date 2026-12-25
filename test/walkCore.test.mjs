import test from "node:test";
import assert from "node:assert/strict";
import { unwrapAngle, arrowAngle, bearingDeg, cleanLandmark, compassPoint, distanceM, guideUsable, hasArrived, headingOf, walkUrl } from "../lib/walkCore.js";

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

test("arrow turns by the difference", () => {
  assert.equal(arrowAngle(0, 90), 90);
  assert.equal(arrowAngle(90, 0), 270);
  assert.equal(arrowAngle(350, 10), 20);
  assert.equal(arrowAngle(null, 10), null);
});

test("distance in metres", () => {
  const m = distanceM(A, { lat: 23.001, lng: 72.5 });
  assert.ok(m > 105 && m < 117);
  assert.equal(distanceM(A, undefined), null);
});

test("arrival needs both closeness and a sure position", () => {
  assert.equal(hasArrived(30, 10), true);
  assert.equal(hasArrived(50, 40), true);
  assert.equal(hasArrived(51, 10), false);
  assert.equal(hasArrived(30, 90), false);
  assert.equal(hasArrived(30, undefined), false);
  assert.equal(hasArrived(null, 10), false);
});

test("the arrow is hidden when the position is poor", () => {
  assert.equal(guideUsable(30), true);
  assert.equal(guideUsable(120), true);
  assert.equal(guideUsable(500), false);
  assert.equal(guideUsable(undefined), false);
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

test("compass heading from the phone", () => {
  assert.equal(headingOf({ webkitCompassHeading: 90 }), 90);
  assert.equal(headingOf({ absolute: true, alpha: 270 }), 90);
  assert.equal(headingOf({ absolute: false, alpha: 270 }), null);
  assert.equal(headingOf(null), null);
});

test("walking link", () => {
  assert.ok(walkUrl(1.5, 2.5).includes("destination=1.5,2.5") && walkUrl(1.5, 2.5).includes("travelmode=walking"));
});

test("arrival is a tap kind the server accepts", async () => {
  const { DEAL_KINDS } = await import("../lib/dealsCore.js");
  assert.ok(DEAL_KINDS.includes("arrived"));
  const { shopTotals } = await import("../lib/goingCore.js");
  assert.deepEqual(shopTotals([{ shopId: "a", kind: "arrived", n: 2 }, { shopId: "a", kind: "directions", n: 3 }]), [{ shopId: "a", open: 0, directions: 3, call: 0, arrived: 2 }]);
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

test("held upright, the heading is where the back of the phone faces", () => {
  const up = (alpha, beta = 90, gamma = 0) => Math.round(headingOf({ absolute: true, alpha, beta, gamma }));
  assert.equal(up(0), 0);
  assert.equal(up(270), 90);
  assert.equal(up(180), 180);
  assert.equal(up(90), 270);
  // flat still uses the top edge
  assert.equal(Math.round(headingOf({ absolute: true, alpha: 270, beta: 5, gamma: 2 })), 90);
});

test("the arrow takes the short way across north", () => {
  assert.equal(unwrapAngle(null, 350), 350);
  assert.equal(unwrapAngle(359, 1), 361);
  assert.equal(unwrapAngle(1, 359), -1);
  assert.equal(unwrapAngle(720, 10), 730);
  assert.equal(unwrapAngle(10, 100), 100);
});
