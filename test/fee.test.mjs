import assert from "node:assert/strict";
import test from "node:test";
import { addDays, addMonthToKey, dayDiff } from "../lib/dealsBillingCore.js";
import { overdueRows, totalFee } from "../lib/dealsOverdueCore.js";
import { backStatus, backUpdate, dueWhenBack, feeMoney, isLate, moneyOf, payPeriod, payStart, repeatSteps, stoppedOn, withNext } from "../lib/feeCore.js";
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

test("a shop whose monthly price was removed counts as “did not pay again” once its last paid month is over", () => {
  const s = (until) => ({ id: "x", name: "x", paid: 1, fee: 0, due: null, until });
  assert.deepEqual(withNext([s("2027-01-09"), s("2027-01-10"), s(null)], "2027-01-10").map((x) => x.next), ["no", "waiting", "waiting"]);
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

test("a late shop pays from its old due date; from today only if it was hidden since", () => {
  const today = "2027-01-20";
  const shop = (more) => ({ status: "active", dealsLimit: 10, dealsFee: 149, dealsDue: "2027-01-10", ...more });
  assert.equal(payStart(shop(), today), "2027-01-10");
  assert.equal(payStart(shop({ dealsDue: "2027-02-01" }), today), "2027-02-01", "paid early: added after the days it has");
  assert.equal(payStart(shop({ offDays: [{ from: "2027-01-12", to: "2027-01-15" }] }), today), today);
  assert.equal(payStart(shop({ offDays: [{ from: "2026-12-12", to: "2027-01-09" }] }), today), "2027-01-10", "hidden before it was due: no difference");
  assert.equal(payStart(shop({ trialEndsAt: "2027-01-14T00:00:00Z", status: "trial" }), today), today, "its trial is over: hidden now");
  assert.equal(payStart(shop({ dealsDue: null }), today), null);
  assert.deepEqual(payPeriod({ fee: 149, due: "2027-01-10", start: "2027-01-10", today }), { from: "2027-01-10", to: "2027-02-10", amount: 149, months: 1 });
});

test("days chosen by the admin: whole months at the full price, other days in proportion, and nothing that moves the date back", () => {
  const p = (from, to, fee = 149) => payPeriod({ fee, due: "2027-01-10", start: "2027-01-10", today: "2027-01-20", from, to });
  assert.deepEqual(p("2027-01-10", "2027-02-09"), { from: "2027-01-10", to: "2027-02-10", amount: 149, months: 1, days: 31 });
  assert.deepEqual(p("2027-01-10", "2027-04-09", 149.5), { from: "2027-01-10", to: "2027-04-10", amount: 448.5, months: 3, days: 90 });
  assert.deepEqual(p("2027-01-10", "2027-01-19"), { from: "2027-01-10", to: "2027-01-20", amount: 48, months: 1, days: 10 });
  assert.ok(p("2027-01-10", "2027-01-10").amount > 0);
  for (const [a, b] of [["2027-02-10", "2027-02-01"], ["2026-12-10", "2027-01-09"], ["", "2027-02-01"], ["2027-01-10", undefined], ["2027-02-31", "2027-03-05"], ["2027-01-10", "2029-06-01"], ["2030-01-01", "2030-01-31"]]) assert.ok(p(a, b).error, `${a} ${b}`);
});

test("money left of days the admin chose is worked out from those days, not from a calendar month", () => {
  const shop = (day, more) => paused(day, { dealsDue: "2027-04-10", dealsLastPay: { from: "2027-01-10", to: "2027-04-10", was: "2027-01-10", amount: 400, days: 90, months: 3 }, ...more });
  const m = moneyOf(shop("2027-01-19"));
  assert.deepEqual([m.state, m.used, m.of, m.days, m.rupees, m.known], ["left", 10, 90, 80, 356, true]);
  assert.equal(moneyOf(shop("2027-04-09")).state, "even");
  assert.equal(moneyOf(shop("2027-04-12")).state, "owes");
  assert.deepEqual([moneyOf(shop("2027-01-04")).days, moneyOf(shop("2027-01-04")).rupees], [95, 424], "all of it, and 5 days of the month before");
  const gap = shop("2027-01-04", { dealsLastPay: { from: "2027-01-10", to: "2027-04-10", was: "2027-01-08", amount: 400, days: 90 } });
  assert.deepEqual([moneyOf(gap).days, moneyOf(gap).rupees], [93, 414], "two days between the payments were never paid");
});
