import assert from "node:assert/strict";
import test from "node:test";
import { addDays, addMonthToKey, dayDiff } from "../lib/dealsBillingCore.js";
import { overdueRows, totalFee } from "../lib/dealsOverdueCore.js";
import { backStatus, backUpdate, dueWhenBack, feeMoney, isLate, moneyOf, repeatSteps, stoppedOn, withNext } from "../lib/feeCore.js";
import { feeMessage, resultLine } from "../lib/feeMessage.js";
import { paymentEnding } from "../lib/planEnding.js";
import { tr } from "../lib/ownerLang.js";

const paused = (day, more = {}) => ({ _id: "s", name: "Raju", status: "paused", pausedFrom: "active", pausedAt: `${day}T10:00:00+05:30`, dealsFee: 149, ...more });

test("₹149, stopped on 10 January: unpaid since the 1st owes ₹48, paid on the 1st has 21 days and ₹101 left", () => {
  assert.deepEqual(feeMoney({ fee: 149, due: "2027-01-01", day: "2027-01-10" }), { state: "owes", days: 10, rupees: 48 });
  assert.deepEqual(feeMoney({ fee: 149, due: "2027-02-01", day: "2027-01-10" }), { state: "left", days: 21, rupees: 101, used: 10, of: 31 });
  assert.deepEqual(feeMoney({ fee: 149, due: "2027-01-11", day: "2027-01-10" }), { state: "even", days: 0, rupees: 0 });
  assert.equal(feeMoney({ fee: 149, due: null, day: "2027-01-10" }), null);
});

test("several months: whole months count in full", () => {
  assert.deepEqual(feeMoney({ fee: 149, due: "2026-11-01", day: "2027-01-10" }), { state: "owes", days: 71, rupees: 346 }); // 149 × 2 + 48
  assert.deepEqual(feeMoney({ fee: 149, due: "2027-04-01", day: "2027-01-10" }), { state: "left", days: 80, rupees: 399, used: 10, of: 31 }); // 149 × 2 + 101
});

test("used and left always add up to the price, on every day of every kind of month", () => {
  for (const due of ["2027-01-31", "2027-02-28", "2027-03-31", "2028-03-01", "2027-12-15"]) {
    const start = addMonthToKey(due, -1);
    for (let d = start; d < addDays(due, -1); d = addDays(d, 1)) {
      const left = feeMoney({ fee: 3000, due, day: d });
      const owes = feeMoney({ fee: 3000, due: start, day: d });
      assert.equal(left.used + left.days, left.of);
      assert.equal(left.of, dayDiff(start, due));
      if (addMonthToKey(start, 1) === due) assert.ok(Math.abs(left.rupees + owes.rupees - 3000) <= 1, `${due} ${d}`);
    }
  }
});

test("shown again: unused days are added, hidden days are never late, a settled shop starts a new month", () => {
  const paid = paused("2027-01-10", { dealsDue: "2027-02-01", dealsLastPay: { to: "2027-02-01", amount: 149 } });
  assert.equal(dueWhenBack(paid, "2027-01-20"), "2027-02-10"); // 21 days: 20 January to 9 February
  assert.equal(dueWhenBack(paid, "2027-01-10"), "2027-02-01", "the same day: nothing changes");
  assert.equal(dueWhenBack(paid, "2027-01-11"), "2027-02-01", "the next day: it was never a whole day off");
  assert.equal(dayDiff(dueWhenBack(paused("2027-01-10", { dealsDue: "2027-01-01" }), "2027-03-01"), "2027-03-01"), 10, "10 unpaid days stay 10 days late");
  assert.equal(dueWhenBack({ ...paid, dealsStop: { settled: "returned" } }, "2027-01-20"), "2027-01-20");
  assert.deepEqual(backUpdate(paid, "2027-01-20"), { set: { dealsDue: "2027-02-10", "dealsLastPay.to": "2027-02-10" }, unset: { dealsStop: "" } });
  assert.deepEqual(backUpdate({ ...paid, status: "active" }, "2027-01-20"), { set: {}, unset: {} });
  assert.deepEqual(backUpdate(paused("2027-01-10", { dealsFee: undefined }), "2027-01-20"), { set: {}, unset: {} });
});

test("the money of a stopped shop does not grow, and knows whether the app has the payment", () => {
  const s = paused("2027-01-10", { dealsDue: "2027-01-01" });
  assert.equal(stoppedOn(s), "2027-01-10");
  assert.deepEqual(moneyOf(s, "2027-05-01"), { state: "owes", days: 10, rupees: 48, known: false, settled: null });
  const paid = paused("2027-01-10", { dealsFee: 500, dealsDue: "2027-02-01", dealsLastPay: { to: "2027-02-01", amount: 149 } });
  assert.deepEqual([moneyOf(paid).rupees, moneyOf(paid).known], [101, true], "worth what was paid, not today's price");
  assert.equal(moneyOf({ ...paid, dealsDue: "2027-01-01", dealsLastPay: { to: "2027-01-01", amount: 149 } }).rupees, 161, "owed at today's price");
});

test("overdue list: a stopped shop stays with what it owes until that is settled", () => {
  const owes = paused("2027-01-10", { dealsDue: "2027-01-01" });
  assert.deepEqual([isLate(owes, "2027-03-01"), isLate({ ...owes, dealsStop: { settled: "paid" } }, "2027-03-01"), isLate(paused("2027-01-10", { dealsDue: "2027-02-01" }), "2027-03-01")], [true, false, false]);
  const rows = overdueRows([owes, { _id: "l", name: "Live", status: "active", dealsFee: 100, dealsDue: "2027-01-01" }], "2027-03-01");
  assert.deepEqual(rows.map((r) => [r.name, r.fee, r.stopped, r.daysLate]), [["Live", 100, null, 59], ["Raju", 48, "2027-01-10", 9]]);
  assert.equal(totalFee(rows), 148);
});

test("back to what it was; a plan that is over is not switched on", () => {
  const now = new Date("2027-01-10T00:00:00Z");
  assert.deepEqual(backStatus({ pausedFrom: "active" }, now), { status: "active" });
  assert.deepEqual(backStatus({ pausedFrom: "trial", trialEndsAt: "2027-02-01" }, now), { status: "trial" });
  assert.ok(backStatus({ pausedFrom: "active", paidUntil: "2027-01-01" }, now).over);
});

test("who paid again: shops still in their month are not counted as lost", () => {
  const s = (paid, more = {}) => ({ paid, fee: 149, due: "2027-02-01", ...more });
  const all = withNext([s(0), s(2), s(3), s(1), s(1, { due: "2027-01-01" }), s(1, { stopped: "2027-01-05" }), s(1, { gone: true, fee: 0 }), s(1, { due: "2027-01-10" })], "2027-01-10");
  const [one, two] = repeatSteps(all);
  assert.deepEqual(one, { n: 1, paid: 7, again: 2, no: 3, waiting: 2, percent: 40 });
  assert.deepEqual(two, { n: 2, paid: 2, again: 1, no: 0, waiting: 1, percent: 100 });
  assert.deepEqual(repeatSteps([]), []);
  assert.equal(repeatSteps(withNext([s(1)], "2027-01-10"))[0].percent, null);
});

test("messages: low numbers are left out, all three languages are filled in", () => {
  assert.equal(resultLine("en", { open: 42, directions: 9 }), "In the last 30 days your shop was opened *42 times* and customers asked for directions *9 times*.");
  assert.equal(resultLine("en", { open: 9, directions: 9 }), "");
  assert.ok(!resultLine("en", { open: 42, directions: 1 }).includes("directions"));
  assert.equal(resultLine("en", null), "");
  for (const lang of ["en", "hi", "gu"]) {
    for (const more of [{ late: true }, { late: false }, { stopped: "2027-01-10", owes: 48 }, { stopped: "2027-01-10" }, { due: null }]) {
      const text = feeMessage({ lang, name: "Raju", fee: 149, due: "2027-01-01", numbers: { open: 42, directions: 9 }, ...more });
      assert.ok(text.includes("*Raju*") && text.includes("42") && !/[{}]|undefined|null/.test(text), text);
    }
    for (const k of ["pePayToday", "pePayTomorrow", "pePayInDays", "pePayDate", "pePayCall", "pePayWaText", "pePayNoPhone", "peBackCall", "peBackWaText"]) assert.ok(tr(lang)[k], `${lang} ${k}`);
  }
});

test("payment pop-up: from two days before up to the due day", () => {
  const at = (day) => paymentEnding({ dealsFee: 149, dealsDue: "2027-01-01" }, new Date(`${day}T09:00:00+05:30`))?.daysLeft ?? null;
  assert.deepEqual(["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"].map(at), [null, 2, 1, 0, null]);
  assert.equal(paymentEnding({ dealsDue: "2027-01-01" }, new Date("2027-01-01T09:00:00Z")), null);
});
