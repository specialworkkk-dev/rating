// Run with: npm test
import assert from "node:assert/strict";
import test from "node:test";
import { AUTO_WINDOW_DAYS, MISSED_SCAN_DAYS, autoWindowStart, isDayKey, isOutsideWindow, missedDayKeys } from "../lib/burnWindow.js";
import { activeUntil, publicShop } from "../lib/shop.js";

const Y = "2027-06-30"; // "yesterday" in these tests

test("isDayKey accepts real days only", () => {
  assert.ok(isDayKey("2027-02-28"));
  for (const bad of ["2027-02-31", "2027-13-01", "27-01-01", "", null, 5, "2027-1-1"]) assert.equal(isDayKey(bad), false, String(bad));
});

test("window start is 60 days before yesterday", () => {
  assert.equal(autoWindowStart(Y), "2027-05-01");
  assert.equal(AUTO_WINDOW_DAYS, 60);
});

test("nothing is missed while the first burn day is inside the window", () => {
  assert.deepEqual(missedDayKeys("2027-05-01", Y), { days: [], truncated: false });
  assert.deepEqual(missedDayKeys("2027-06-20", Y), { days: [], truncated: false });
  assert.deepEqual(missedDayKeys("2027-07-05", Y), { days: [], truncated: false }); // not started yet
});

test("days before the window are missed, the window's first day is not", () => {
  const { days, truncated } = missedDayKeys("2027-04-28", Y);
  assert.deepEqual(days, ["2027-04-28", "2027-04-29", "2027-04-30"]);
  assert.equal(truncated, false);
});

test("handled days are left out", () => {
  const { days } = missedDayKeys("2027-04-28", Y, new Set(["2027-04-29"]));
  assert.deepEqual(days, ["2027-04-28", "2027-04-30"]);
});

test("a very old first burn day is cut, and says so", () => {
  const { days, truncated } = missedDayKeys("2020-01-01", Y);
  assert.equal(days.length, MISSED_SCAN_DAYS);
  assert.equal(truncated, true);
  assert.equal(days.at(-1), "2027-04-30");
});

test("only finished days older than the window, from the first burn day on, can be decided by hand", () => {
  assert.ok(isOutsideWindow("2027-04-30", "2027-01-01", Y));
  assert.equal(isOutsideWindow("2027-05-01", "2027-01-01", Y), false); // the nightly job still has it
  assert.equal(isOutsideWindow("2026-12-31", "2027-01-01", Y), false); // before the first burn day
  assert.equal(isOutsideWindow("2027-04-31", "2027-01-01", Y), false); // not a real day
});

test("activeUntil: the end of a live trial or paid period, else null", () => {
  const now = new Date("2027-06-01T10:00:00Z");
  const end = new Date("2027-06-10T00:00:00Z");
  assert.equal(activeUntil({ status: "trial", trialEndsAt: end }, now), end.toISOString());
  assert.equal(activeUntil({ status: "active", paidUntil: end }, now), end.toISOString());
  assert.equal(activeUntil({ status: "active", paidUntil: null }, now), null);
  assert.equal(activeUntil({ status: "paused", paidUntil: end }, now), null);
  assert.equal(activeUntil({ status: "trial", trialEndsAt: new Date("2027-05-01") }, now), null); // already over
  assert.equal(publicShop({ _id: "1", name: "S", slug: "s", status: "active", paidUntil: new Date(Date.now() + 864e5) }).active, true);
});
