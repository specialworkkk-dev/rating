import assert from "node:assert/strict";
import test from "node:test";
import { istDayKey, planEnding, WARN_DAYS } from "../lib/planEnding.js";
import { waHref } from "../lib/phone.js";

const NOW = new Date("2026-12-23T06:00:00Z"); // 11:30 in India
const at = (iso) => new Date(iso);

test("nothing to show far from the end, or without an end date", () => {
  assert.equal(planEnding({ status: "active", paidUntil: at("2027-02-01T00:00:00Z") }, NOW), null);
  assert.equal(planEnding({ status: "active" }, NOW), null, "no end date");
  assert.equal(planEnding({ status: "trial", trialEndsAt: at("2026-12-31T20:00:00Z") }, NOW), null, "8 days away");
});

test("shows from 7 days before the end, counting days in India", () => {
  assert.equal(WARN_DAYS, 7);
  assert.equal(planEnding({ status: "trial", trialEndsAt: at("2026-12-30T10:00:00Z") }, NOW).daysLeft, 7);
  const e = planEnding({ status: "active", paidUntil: at("2026-12-26T10:00:00Z") }, NOW);
  assert.deepEqual(e, { kind: "plan", daysLeft: 3, endsOn: "2026-12-26" });
  assert.equal(planEnding({ status: "trial", trialEndsAt: at("2026-12-24T10:00:00Z") }, NOW).kind, "trial");
});

test("today and tomorrow, and late-evening ends belong to the Indian date", () => {
  assert.equal(planEnding({ status: "active", paidUntil: at("2026-12-23T12:00:00Z") }, NOW).daysLeft, 0);
  assert.equal(planEnding({ status: "active", paidUntil: at("2026-12-24T01:00:00Z") }, NOW).daysLeft, 1);
  // 19:00 UTC is already the next day in India
  assert.equal(planEnding({ status: "active", paidUntil: at("2026-12-23T19:00:00Z") }, NOW).daysLeft, 1);
  assert.equal(planEnding({ status: "active", paidUntil: at("2026-12-23T19:00:00Z") }, NOW).endsOn, "2026-12-24");
});

test("a shop that is not live shows nothing here (it has its own 'plan ended' screen)", () => {
  assert.equal(planEnding({ status: "active", paidUntil: at("2026-12-22T00:00:00Z") }, NOW), null, "already ended");
  assert.equal(planEnding({ status: "paused", paidUntil: at("2026-12-25T00:00:00Z") }, NOW), null, "paused");
});

test("the day key rolls over at midnight in India", () => {
  assert.equal(istDayKey(new Date("2026-12-23T18:29:00Z").getTime()), "2026-12-23");
  assert.equal(istDayKey(new Date("2026-12-23T18:31:00Z").getTime()), "2026-12-24");
});

test("WhatsApp link: Indian mobiles get 91, text is encoded", () => {
  assert.equal(waHref("+91 98765 43210"), "https://wa.me/919876543210");
  assert.equal(waHref("9876543210", "Hi & bye"), "https://wa.me/919876543210?text=Hi%20%26%20bye");
  assert.equal(waHref("09876543210"), "https://wa.me/919876543210");
  assert.equal(waHref("+44 7700 900123"), "https://wa.me/447700900123");
});
