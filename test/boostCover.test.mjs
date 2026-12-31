import { test } from "node:test";
import assert from "node:assert/strict";
import { boostCover, breaksHold, daysAllowed, holdDays, longestBooking, refundFor } from "../lib/boostCore.js";
import { tr } from "../lib/ownerLang.js";

const today = "2026-12-30";
const boost = { startsOn: "2026-12-30", endsOn: "2027-01-03", today, maxDays: 30 };
const p = (id, till) => ({ id, till });

test("boost cover: nothing to say while some product lasts as long as the boost, or after the boost", () => {
  assert.equal(boostCover({ ...boost, products: [p("a", "2027-01-03"), p("b", today)] }), null);
  assert.equal(boostCover({ ...boost, today: "2027-01-04", products: [] }), null);
});

test("boost cover: products ending first are kept to the boost's last day, and the extra days are counted", () => {
  const c = boostCover({ ...boost, products: [p("a", today), p("b", "2027-01-01")] });
  assert.equal(c.state, "ends");
  assert.equal(c.until, "2027-01-01");
  assert.equal(c.target, "2027-01-03");
  assert.deepEqual(c.keep, ["a", "b"]);
  assert.equal(c.extraDays, 4 + 2);
  assert.equal(boostCover({ ...boost, products: [p("a", today)] }).state, "tonight");
});

test("boost cover: nothing running has no button; a product can't be kept past its limit", () => {
  assert.deepEqual(boostCover({ ...boost, products: [] }).keep, []);
  assert.equal(boostCover({ ...boost, products: [] }).state, "none");
  const limited = boostCover({ ...boost, maxDays: 2, products: [p("a", today)] });
  assert.equal(limited.target, "2026-12-31");
  assert.deepEqual(limited.keep, ["a"]);
  assert.deepEqual(boostCover({ ...boost, maxDays: 2, products: [p("a", "2026-12-31")] }).keep, []); // already as long as allowed
});

test("boost cover: a boost that starts later than a product may reach gets no button yet", () => {
  const later = boostCover({ startsOn: "2027-01-20", endsOn: "2027-01-24", today, maxDays: 7, products: [p("a", today)] });
  assert.deepEqual(later.keep, []);
  assert.ok(later.target < later.startsOn);
});

test("boost cover: of several bookings the longest one is warned about", () => {
  const f = { type: "featured", startsOn: "2027-01-01", endsOn: "2027-01-05" };
  const b = { type: "banner", startsOn: "2026-12-30", endsOn: "2027-01-05" };
  assert.deepEqual(longestBooking([b, f]), { type: "featured", startsOn: "2026-12-30", endsOn: "2027-01-05" });
  assert.equal(longestBooking([]), null);
});

test("boost cover: every message is there in all three languages", () => {
  const keys = Object.keys(tr("en")).filter((k) => k.startsWith("bstCov"));
  assert.equal(keys.length, 17);
  for (const lang of ["hi", "gu"]) for (const k of keys) assert.notEqual(tr(lang)[k], tr("en")[k], `${lang} ${k}`);
});

test("boost hold: the owner can change products freely but can't leave a boosted shop empty", () => {
  const till = "2027-01-03";
  const long = p("a", till);
  const other = p("b", till);
  const short = p("c", today);
  assert.equal(breaksHold([long, other], [other], till, today), false); // one of two removed
  assert.equal(breaksHold([long], [], till, today), true); // the last one
  assert.equal(breaksHold([long, short], [short], till, today), true); // what is left would end before the boost
  assert.equal(breaksHold([long, short], [long], till, today), false);
  assert.equal(breaksHold([long], [p("a", "2027-01-01")], till, today), true); // the last one ended early
  assert.equal(breaksHold([short], [], till, today), true); // never down to nothing
  assert.equal(breaksHold([short, p("d", today)], [short], till, today), false);
  assert.equal(breaksHold([], [], till, today), false);
});

test("boost hold: keeping every product to the last day adds these product-days", () => {
  assert.equal(holdDays([p("a", today), p("b", "2027-01-01"), p("c", "2027-02-01")], "2027-01-03"), 4 + 2);
  assert.equal(holdDays([], "2027-01-03"), 0);
});

test("boost refund: the unused days' share of what was paid, today counting as used", () => {
  const b = { price: 200, days: 5, startsOn: today };
  const back = (day) => refundFor(b, day).amount;
  assert.equal(back("2026-12-29"), 200); // not started
  assert.equal(back(today), 160);
  assert.equal(back("2026-12-31"), 120);
  assert.equal(back("2027-01-03"), 0);
  assert.equal(back("2027-02-01"), 0);
  assert.deepEqual(refundFor({ price: 100, days: 3, startsOn: today }, today), { price: 100, days: 3, used: 1, left: 2, lost: 0, lostAmount: 0, amount: 67 });
  assert.equal(refundFor({ price: 0, days: 5, startsOn: today }, today).amount, 0);
});

test("boost hold: a product may always be listed up to the boost's last day, so it can replace an old one", () => {
  assert.equal(daysAllowed(2, null, today), 2); // no boost: the shop's own limit
  assert.equal(daysAllowed(2, "2027-01-03", today), 5);
  assert.equal(daysAllowed(60, "2027-01-03", today), 60);
  assert.equal(daysAllowed(7, today, today), 7);
});
