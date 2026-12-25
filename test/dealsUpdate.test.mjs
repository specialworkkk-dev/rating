import test from "node:test";
import assert from "node:assert/strict";
import { cleanUpdate, extraDays, listingPlan } from "../lib/dealsUpdateCore.js";

const NOW = new Date("2026-03-10T08:00:00+05:30");

test("cleanUpdate: new prices and last day are worked out like when adding", () => {
  const r = cleanUpdate({ oldPrice: "1000", newPrice: "650", endsOn: "2026-03-12" }, NOW, 7);
  assert.equal(r.data.percent, 35);
  assert.equal(r.data.newPrice, 650);
  assert.equal(r.data.endsAt.toISOString(), new Date("2026-03-12T23:59:59.999+05:30").toISOString());
  assert.equal(cleanUpdate({ oldPrice: "1000", percent: "20", endsOn: "2026-03-10" }, NOW, 7).data.newPrice, 800);
});

test("cleanUpdate: refuses a higher new price, a past day and a day beyond the allowed days", () => {
  assert.match(cleanUpdate({ oldPrice: "500", newPrice: "600", endsOn: "2026-03-12" }, NOW, 7).error, /lower/);
  assert.match(cleanUpdate({ newPrice: "50", endsOn: "2026-03-09" }, NOW, 7).error, /past/);
  assert.match(cleanUpdate({ newPrice: "50", endsOn: "2026-03-17" }, NOW, 7).error, /at most 7 days/);
  assert.ok(cleanUpdate({ newPrice: "50", endsOn: "2026-03-16" }, NOW, 7).data); // today + 6 = the 7th day
  assert.ok(cleanUpdate({ newPrice: "50", endsOn: "nope" }, NOW, 7).error);
  assert.ok(cleanUpdate(null, NOW, 7).error);
});

test("listingPlan: a live product keeps its record when the price is the same", () => {
  const listing = { price: 2, from: "2026-03-08", to: "2026-03-10" };
  assert.deepEqual(listingPlan({ listing, live: true, price: 2, endsOn: "2026-03-11", now: NOW }), { set: { to: "2026-03-11" } });
  assert.deepEqual(listingPlan({ listing, live: true, price: 2, endsOn: "2026-03-10", now: NOW }), { set: { to: "2026-03-10" } }); // unchanged day
});

test("listingPlan: if the shop's price changed, only the extra days get the new price", () => {
  const listing = { price: 2, from: "2026-03-08", to: "2026-03-10" };
  assert.deepEqual(listingPlan({ listing, live: true, price: 3, endsOn: "2026-03-12", now: NOW }), { create: { from: "2026-03-11", to: "2026-03-12", price: 3, hides: [] } });
  // a shorter run never raises the price of days already shown
  assert.deepEqual(listingPlan({ listing: { ...listing, to: "2026-03-14" }, live: true, price: 3, endsOn: "2026-03-12", now: NOW }), { set: { to: "2026-03-12" } });
});

test("listingPlan: an ended product put back is a new record from today (the gap is not charged)", () => {
  const listing = { price: 2, from: "2026-03-01", to: "2026-03-08" };
  assert.deepEqual(listingPlan({ listing, live: false, price: 2, endsOn: "2026-03-10", now: NOW }), { create: { from: "2026-03-10", to: "2026-03-10", price: 2, hides: [] } });
  assert.deepEqual(listingPlan({ listing: null, live: true, price: 0, endsOn: "2026-03-11", now: NOW }).create.from, "2026-03-10");
});

test("listingPlan: a product the admin hid stays unbilled while hidden", () => {
  const r = listingPlan({ listing: { price: 2, from: "2026-03-01", to: "2026-03-08" }, live: false, price: 2, endsOn: "2026-03-11", hidden: true, now: NOW });
  assert.deepEqual(r.create.hides, [{ from: "2026-03-10", to: null }]);
});

test("extraDays: only days not yet shown are new", () => {
  assert.equal(extraDays({ live: true, currentEnd: "2026-03-10", endsOn: "2026-03-11", today: "2026-03-10" }), 1);
  assert.equal(extraDays({ live: true, currentEnd: "2026-03-12", endsOn: "2026-03-11", today: "2026-03-10" }), 0);
  assert.equal(extraDays({ live: false, currentEnd: "2026-03-08", endsOn: "2026-03-10", today: "2026-03-10" }), 1);
  assert.equal(extraDays({ live: false, currentEnd: "2026-03-08", endsOn: "2026-03-12", today: "2026-03-10" }), 3);
});

test("cleanUpdate: the product type can be set, cleared, or left alone", () => {
  const base = { oldPrice: "100", newPrice: "80", endsOn: "2026-03-12" };
  assert.equal(cleanUpdate(base, NOW, 7).data.category, undefined); // not sent: unchanged
  assert.equal(cleanUpdate(base, NOW, 7).clearCategory, undefined);
  assert.equal(cleanUpdate({ ...base, category: "vegetables" }, NOW, 7).data.category, "vegetables");
  const cleared = cleanUpdate({ ...base, category: "" }, NOW, 7);
  assert.equal(cleared.clearCategory, true);
  assert.equal(cleared.data.category, undefined);
  assert.ok(cleanUpdate({ ...base, category: "nonsense" }, NOW, 7).error);
});
