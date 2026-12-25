import test from "node:test";
import assert from "node:assert/strict";
import { alertMessage, alertSignature, buildAlerts, requestsOf, runOutDay, shouldSend } from "../lib/usageCore.js";

const quiet = { percent: 5, projectedPercent: 10, reqPercent: 5, reqProjectedPercent: 10, reqRunOut: null, commercialWarning: 0 };

test("requests: 10 per Nearby visit, 2 per rating-side call", () => {
  assert.equal(requestsOf(1000, 500), 11_000);
  assert.equal(requestsOf(0, 0), 0);
  assert.equal(requestsOf(undefined, null), 0);
});

test("the day the allowance runs out", () => {
  const base = { limit: 1_000_000, today: "2026-01-10", monthEnd: "2026-01-31" };
  assert.equal(runOutDay({ ...base, used: 400_000, perDay: 50_000 }), "2026-01-22");
  assert.equal(runOutDay({ ...base, used: 400_000, perDay: 10_000 }), null); // lasts past the month
  assert.equal(runOutDay({ ...base, used: 1_000_000, perDay: 0 }), "2026-01-10");
  assert.equal(runOutDay({ ...base, used: 10, perDay: 0 }), null);
  assert.equal(runOutDay({ ...base, limit: 0, used: 10, perDay: 5 }), null);
});

test("nothing to say when all is well", () => {
  assert.deepEqual(buildAlerts(quiet, { percent: 10 }), []);
});

test("70 % warns, 90 % is critical", () => {
  const a = buildAlerts({ ...quiet, reqPercent: 72, reqRunOut: "2026-01-25" }, { percent: 10 });
  assert.equal(a.length, 1);
  assert.equal(a[0].level, "warning");
  assert.match(a[0].text, /72%.*25 Jan/);
  const b = buildAlerts({ ...quiet, reqPercent: 93 }, { percent: 10 });
  assert.equal(b[0].level, "critical");
});

test("going to pass the limit warns even while the use so far is low", () => {
  const a = buildAlerts({ ...quiet, reqProjectedPercent: 130, reqRunOut: "2026-01-28" }, { percent: 10 });
  assert.equal(a[0].id, "reqproj");
  assert.match(a[0].text, /28 Jan/);
});

test("database and paying-on-free-plan warnings", () => {
  const a = buildAlerts({ ...quiet, commercialWarning: 3 }, { percent: 85 });
  assert.deepEqual(a.map((x) => x.id).sort(), ["commercial", "db"]);
  assert.equal(buildAlerts(quiet, { percent: 95 })[0].level, "critical");
});

test("a message is sent only when the state changes", () => {
  const a = buildAlerts({ ...quiet, reqPercent: 75 }, { percent: 10 });
  assert.equal(shouldSend([], "2026-01", ""), false);
  assert.equal(shouldSend(a, "2026-01", ""), true);
  assert.equal(shouldSend(a, "2026-01", alertSignature("2026-01", a)), false); // same as last time
  const b = buildAlerts({ ...quiet, reqPercent: 92 }, { percent: 10 });
  assert.equal(shouldSend(b, "2026-01", alertSignature("2026-01", a)), true); // got worse: say it again
  assert.equal(shouldSend(a, "2026-02", alertSignature("2026-01", a)), true); // a new month
});

test("the message names every problem", () => {
  const m = alertMessage(buildAlerts({ ...quiet, reqPercent: 95, commercialWarning: 1 }, { percent: 90 }));
  assert.match(m, /requests/);
  assert.match(m, /non-commercial/);
  assert.match(m, /Database/);
});
