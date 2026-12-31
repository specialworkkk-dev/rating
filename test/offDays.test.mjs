import test from "node:test";
import assert from "node:assert/strict";
import { refundFor } from "../lib/boostCore.js";
import * as days from "../lib/dealsBillingCore.js";
import { limitUpdate, offChange, offFrom, offPeriods, offUpdate, pressSwitch, switchTimes } from "../lib/offDaysCore.js";

const { chargeDays, daysIn, summarize } = days;
const end = (day) => new Date(`${day}T23:59:59.999+05:30`);
const at = (day) => new Date(`${day}T11:00:00+05:30`);
const today = "2026-12-31";

test("days in several times: a day in two of them counts once", () => {
  assert.equal(daysIn([{ from: "2026-12-05", to: "2026-12-08" }, { from: "2026-12-07", to: "2026-12-10" }], "2026-12-01", "2026-12-31"), 6);
  assert.equal(daysIn([{ from: "2026-12-20", to: null }, { from: "2026-12-22", to: "2026-12-23" }], "2026-12-01", "2026-12-31"), 12);
  assert.equal(daysIn([{ from: "2026-12-05", to: "2026-12-04" }], "2026-12-01", "2026-12-31"), 0);
  assert.equal(daysIn(undefined, "2026-12-01", "2026-12-31"), 0);
});

test("a shop is off from the day after its plan ended or it was paused; the day itself still counts", () => {
  assert.equal(offFrom({ status: "active" }), null); // no end date: every lari shop
  assert.equal(offFrom({ status: "active", paidUntil: end("2026-12-20") }), "2026-12-21");
  assert.equal(offFrom({ status: "trial", trialEndsAt: end("2026-12-20"), paidUntil: end("2027-05-01") }), "2026-12-21");
  assert.equal(offFrom({ status: "paused", pausedAt: at("2026-12-27") }), "2026-12-28");
  assert.equal(offFrom({ status: "paused", pausedFrom: "active", paidUntil: end("2026-12-10"), pausedAt: at("2026-12-27") }), "2026-12-11"); // had ended before
  assert.equal(offFrom({ status: "active", dealsOffFrom: "2026-12-15" }), "2026-12-15");
});

test("a paused shop is not charged while it is off, and is again from the day it is back", () => {
  const l = { shopId: "a", dealId: "p", price: 2, from: "2026-12-26", to: "2027-01-10" };
  const paused = { status: "paused", pausedFrom: "active", pausedAt: at("2026-12-27") };
  const bill = (shop, to = today) => summarize([l], "2026-12-01", to, new Map([["a", offPeriods(shop)]])).get("a")?.days || 0;
  assert.equal(bill({ status: "active" }), 6);
  assert.equal(bill(paused), 2); // 26, 27
  // Resumed on the 30th: off on the 28th and 29th.
  const c = offChange(paused, { status: "active" }, "2026-12-30");
  assert.deepEqual(c, { period: { from: "2026-12-28", to: "2026-12-29" }, shownOn: "2026-12-30" });
  assert.equal(bill({ status: "active", offDays: [c.period], shownOn: c.shownOn }), 4);
});

test("renewing keeps the days the plan was over, and paused and resumed on one day loses nothing", () => {
  const ended = { status: "active", paidUntil: end("2026-12-20") };
  assert.deepEqual(offChange(ended, { status: "active", paidUntil: end("2027-01-31") }, today), { period: { from: "2026-12-21", to: "2026-12-30" }, shownOn: today });
  assert.equal(offChange({ status: "paused", pausedAt: at(today) }, { status: "active" }, today).period, null);
  // Paused only now, although its plan ended long ago: nothing to write down, it is off since then.
  assert.equal(offChange(ended, { ...ended, status: "paused", pausedFrom: "active", pausedAt: at(today) }, today).period, null);
});

test("an end date typed in the past never makes days free on which the shop was shown", () => {
  const before = { status: "active", paidUntil: end("2027-01-31") };
  const after = { status: "active", paidUntil: end("2026-12-01") };
  const c = offChange(before, after, today);
  assert.deepEqual(c, { period: null, shownOn: today });
  assert.equal(offFrom({ ...after, shownOn: c.shownOn }), "2027-01-01");
  // Off, and the date moved back even further: still off from the same day.
  const off = { status: "active", paidUntil: end("2026-12-20") };
  assert.equal(offFrom({ ...after, shownOn: offChange(off, after, today).shownOn }), "2026-12-21");
  // Off, and the date corrected to a later day that is over too: only the days before it are written down.
  assert.deepEqual(offChange(off, { status: "active", paidUntil: end("2026-12-25") }, today).period, { from: "2026-12-21", to: "2026-12-25" });
});

test("one reason to be off goes while another stays, on one day: that day is still off", () => {
  // Trial over since the 30th; paused today, then the trial made longer while it is still paused.
  const before = { status: "paused", pausedFrom: "trial", trialEndsAt: end("2026-12-29"), pausedAt: at(today) };
  const c = offChange(before, { ...before, trialEndsAt: end("2027-01-31") }, today);
  assert.deepEqual(c, { period: { from: "2026-12-30", to: today }, shownOn: null });
});

test("paused, dates changed and back again, all on one day: that day counts as shown", () => {
  let s = { status: "active", paidUntil: end("2026-12-25") };
  const step = (after) => {
    const { set, push } = offUpdate(s, after, today);
    s = { ...after, ...set, offDays: push.$push ? [...(s.offDays || []), push.$push.offDays] : set.offDays || s.offDays };
  };
  step({ ...s, status: "paused", pausedFrom: "active", pausedAt: at(today) });
  step({ ...s, paidUntil: end("2027-01-31") });
  assert.deepEqual(s.offDays, [{ from: "2026-12-26", to: today }]);
  step({ ...s, status: "active", pausedAt: undefined });
  assert.deepEqual(s.offDays, [{ from: "2026-12-26", to: "2026-12-30" }]);
  assert.equal(chargeDays({ from: "2026-12-20", to: "2027-01-20" }, "2026-12-01", today, offPeriods(s)), 7);
});

test("random changes: every day the shop was shown is charged, every other day is free", () => {
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const { addDays, dayDiff } = days;
  for (let run = 0; run < 400; run++) {
    let s = { status: "active", dealsLimit: 5, ...(rnd(2) ? { paidUntil: end(addDays("2026-10-01", rnd(20))) } : {}) };
    const shown = new Set();
    const isUp = (d) => s.status !== "paused" && s.dealsLimit > 0 && !(s.status === "active" && s.paidUntil && s.paidUntil < at(d)) && !(s.status === "trial" && s.trialEndsAt && s.trialEndsAt < at(d));
    for (let d = "2026-10-01"; d <= "2026-12-31"; d = addDays(d, 1)) {
      if (isUp(d)) shown.add(d);
      for (let k = rnd(6) === 0 ? 1 + rnd(3) : 0; k > 0; k--) {
        const before = s;
        const apply = (after) => {
          const { set, push } = offUpdate(before, after, d);
          s = { ...after, ...set, offDays: push.$push ? [...(before.offDays || []), push.$push.offDays] : set.offDays || before.offDays };
        };
        const what = rnd(5);
        if (what === 0 && s.status !== "paused") apply({ ...s, status: "paused", pausedFrom: s.status, pausedAt: at(d) });
        else if (what === 1 && s.status === "paused") apply({ ...s, status: s.pausedFrom, pausedAt: undefined });
        else if (what === 2) apply({ ...s, status: "active", pausedAt: undefined, paidUntil: end(addDays(d, 5 + rnd(40))) });
        else if (what === 3) apply({ ...s, paidUntil: end(addDays(d, rnd(60) - 20)) });
        else if (what === 4) {
          const u = limitUpdate(s, rnd(2) * 5, d);
          s = { ...s, ...u.$set, ...(u.$unset ? { dealsOffFrom: undefined } : {}), offDays: u.$push ? [...(s.offDays || []), u.$push.offDays] : u.$set.offDays || s.offDays };
        }
        if (isUp(d)) shown.add(d);
      }
    }
    const charged = [];
    for (let d = "2026-10-01"; dayDiff(d, "2026-12-31") >= 0; d = addDays(d, 1)) if (chargeDays({ from: d, to: d }, d, d, offPeriods(s))) charged.push(d);
    assert.deepEqual(charged, [...shown].sort(), `run ${run}`);
  }
});

test("the product limit: 0 and back again, whoever sets it, and a shop that was at 0 before days were kept", () => {
  assert.deepEqual(limitUpdate({ status: "active", dealsLimit: 5 }, 8, today), { $set: { dealsLimit: 8 } });
  assert.deepEqual(limitUpdate({ status: "active", dealsLimit: 5 }, 0, "2026-12-10"), { $set: { dealsLimit: 0, shownOn: "2026-12-10", dealsOffFrom: "2026-12-11" } });
  const off = { status: "active", dealsLimit: 0, shownOn: "2026-12-10", dealsOffFrom: "2026-12-11", updatedAt: at("2026-12-20") };
  const back = { $set: { dealsLimit: 5, shownOn: today }, $unset: { dealsOffFrom: "" }, $push: { offDays: { from: "2026-12-11", to: "2026-12-30" } } };
  assert.deepEqual(limitUpdate(off, 5, today), back);
  const old = { status: "active", dealsLimit: 0, updatedAt: at("2026-12-10") };
  assert.equal(offFrom(old), "2026-12-11");
  assert.deepEqual(limitUpdate(old, 5, today), back);
  // Paused before its day was written down: written now, because the pause moves the date of its last change.
  assert.equal(offUpdate(old, { ...old, status: "paused", pausedFrom: "active", pausedAt: at(today) }, today).set.dealsOffFrom, "2026-12-11");
  assert.equal(offFrom({ status: "active", dealsLimit: 5, updatedAt: at("2026-12-10") }), null);
});

test("hidden by the admin and shop off on the same day: taken off the bill once", () => {
  const l = { from: "2026-12-20", to: "2026-12-29", hides: [{ from: "2026-12-22", to: "2026-12-25" }] };
  assert.equal(chargeDays(l, "2026-12-01", today, [{ from: "2026-12-24", to: "2026-12-27" }]), 4); // 20, 21, 28, 29
});

test("a switch: off and on again, pressed twice, and one switched off before times were kept", () => {
  const off = pressSwitch(undefined, false, null, true, "2026-12-10");
  assert.deepEqual(off, [{ from: "2026-12-11", to: null }]);
  assert.deepEqual(pressSwitch(off, true, null, true, "2026-12-12"), off);
  assert.deepEqual(pressSwitch(off, true, null, false, "2026-12-14"), [{ from: "2026-12-11", to: "2026-12-13" }]);
  assert.deepEqual(pressSwitch(off, true, null, false, "2026-12-10"), []); // the same day
  assert.deepEqual(switchTimes(undefined, true, at("2026-12-10")), [{ from: "2026-12-11", to: null }]);
  assert.deepEqual(pressSwitch(undefined, true, at("2026-12-10"), false, "2026-12-14"), [{ from: "2026-12-11", to: "2026-12-13" }]);
});

test("money back: days customers could not see a boost are given back, today or after it is over", () => {
  const b = { price: 100, days: 10, startsOn: "2026-12-26" }; // until 4 Jan
  assert.deepEqual(refundFor(b, today), { price: 100, days: 10, used: 6, left: 4, lost: 0, lostAmount: 0, amount: 40 });
  assert.deepEqual(refundFor(b, today, [{ from: "2026-12-28", to: null }]), { price: 100, days: 10, used: 2, left: 8, lost: 4, lostAmount: 40, amount: 80 });
  assert.equal(refundFor(b, "2027-02-01", [{ from: "2026-12-28", to: "2026-12-29" }]).amount, 20);
  assert.equal(refundFor(b, "2026-12-20", [{ from: "2026-12-01", to: null }]).amount, 100); // not started: all of it, once
});
