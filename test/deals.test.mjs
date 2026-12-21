import assert from "node:assert/strict";
import test from "node:test";
import { cleanDeal, cleanDealsLimit, cleanLocation, distanceKm, endOfIstDay, fmtKm, istToday, matchesQuery, percentFrom } from "../lib/dealsCore.js";

const now = new Date("2026-12-21T10:00:00+05:30");
const day = (n) => istToday(new Date(now.getTime() + n * 86400e3));

test("a product with old and new price gets its percent worked out", () => {
  const r = cleanDeal({ name: " Kaju katli ", oldPrice: "800", newPrice: "600", endsOn: day(3) }, now);
  assert.equal(r.data.percent, 25);
  assert.equal(r.data.name, "Kaju katli");
  assert.equal(r.data.endsAt.toISOString(), "2026-12-24T18:29:59.999Z");
});

test("old price and percent give the new price; only a percent is fine too", () => {
  assert.equal(cleanDeal({ name: "Tea", oldPrice: 200, percent: 20, endsOn: day(1) }, now).data.newPrice, 160);
  const only = cleanDeal({ name: "Tea", percent: 30, endsOn: day(1) }, now).data;
  assert.equal(only.percent, 30);
  assert.equal(only.newPrice, null);
});

test("bad products are refused with a clear message", () => {
  const no = (b) => assert.ok(cleanDeal({ name: "Tea", endsOn: day(2), ...b }, now).error, JSON.stringify(b));
  no({}); // no discount at all
  no({ name: "T" });
  no({ name: "x".repeat(61), percent: 10 });
  no({ oldPrice: 100, newPrice: 100 }); // not cheaper
  no({ oldPrice: 100, newPrice: 150 });
  no({ percent: 0 });
  no({ percent: 99 });
  no({ percent: "abc" });
  no({ newPrice: -5 });
  no({ newPrice: "1e99" });
  no({ percent: 10, endsOn: "" });
  no({ percent: 10, endsOn: "2026-02-30" }); // not a real day
  no({ percent: 10, endsOn: day(-1) }); // past
  no({ percent: 10, endsOn: day(61) }); // too long
  assert.ok(cleanDeal(null, now).error);
  assert.ok(!cleanDeal({ name: "Tea", percent: 10, endsOn: day(0) }, now).error); // today is allowed
  assert.ok(!cleanDeal({ name: "Tea", percent: 10, endsOn: day(59) }, now).error); // 60 days counting today
  assert.ok(cleanDeal({ name: "Tea", percent: 10, endsOn: day(60) }, now).error);
  // the admin's days limit for the shop
  assert.ok(!cleanDeal({ name: "Tea", percent: 10, endsOn: day(6) }, now, 7).error);
  assert.match(cleanDeal({ name: "Tea", percent: 10, endsOn: day(7) }, now, 7).error, /at most 7 days/);
  assert.ok(!cleanDeal({ name: "Tea", percent: 10, endsOn: day(0) }, now, 1).error);
  assert.match(cleanDeal({ name: "Tea", percent: 10, endsOn: day(1) }, now, 1).error, /at most 1 day\./);
});

test("rupee signs and commas in prices are accepted", () => {
  assert.equal(cleanDeal({ name: "Sofa", oldPrice: "₹12,000", newPrice: "₹9,000", endsOn: day(2) }, now).data.percent, 25);
});

test("location: India only, area needed", () => {
  assert.deepEqual(cleanLocation({ lat: 23.0225, lng: 72.5714, area: "Satellite, Ahmedabad", address: "Shop 4" }).data, { lat: 23.0225, lng: 72.5714, area: "Satellite, Ahmedabad", address: "Shop 4" });
  assert.ok(cleanLocation({ lat: 0, lng: 0, area: "Sea" }).error);
  assert.ok(cleanLocation({ lat: 72.5, lng: 23, area: "Swapped" }).error);
  assert.ok(cleanLocation({ lat: "x", lng: 72, area: "Abc" }).error);
  assert.ok(cleanLocation({ lat: 23, lng: 72, area: "" }).error);
  assert.ok(cleanLocation(undefined).error);
});

test("the admin's limit is a whole number 0..50", () => {
  assert.equal(cleanDealsLimit(5), 5);
  assert.equal(cleanDealsLimit("0"), 0);
  for (const bad of [-1, 51, 1.5, "x", null, undefined, NaN]) assert.equal(cleanDealsLimit(bad), null, String(bad));
});

test("distance and labels", () => {
  const a = { lat: 23.0225, lng: 72.5714 }; // Ahmedabad
  const b = { lat: 23.0300, lng: 72.5800 };
  assert.ok(distanceKm(a, b) > 0.8 && distanceKm(a, b) < 1.4);
  assert.equal(Math.round(distanceKm(a, { lat: 19.076, lng: 72.8777 })), 440); // Mumbai
  assert.equal(distanceKm(a, a), 0);
  assert.equal(fmtKm(0.3), "300 m");
  assert.equal(fmtKm(0.01), "50 m");
  assert.equal(fmtKm(2.345), "2.3 km");
  assert.equal(fmtKm(14.6), "15 km");
  assert.equal(fmtKm(null), "");
});

test("the area box matches words anywhere", () => {
  assert.equal(matchesQuery("satellite sweets", "Sharma Sweets", "Satellite, Ahmedabad"), true);
  assert.equal(matchesQuery("surat", "Sharma Sweets", "Satellite, Ahmedabad"), false);
  assert.equal(matchesQuery("", "x"), true);
  assert.equal(matchesQuery("kaju", ["Kaju katli", "Tea"]), true);
});

test("day helpers", () => {
  assert.equal(istToday(new Date("2026-12-21T20:00:00Z")), "2026-12-22"); // already tomorrow in India
  assert.equal(endOfIstDay("2026-12-21").toISOString(), "2026-12-21T18:29:59.999Z");
  assert.equal(endOfIstDay("nope"), null);
  assert.equal(percentFrom(100, 80), 20);
  assert.equal(percentFrom(0, 5), null);
});

test("a price of 0 is refused (old or new)", () => {
  assert.ok(cleanDeal({ name: "Mango", oldPrice: "0", percent: "10", endsOn: day(2) }, now).error);
  assert.ok(cleanDeal({ name: "Mango", oldPrice: "100", newPrice: "0", endsOn: day(2) }, now).error);
});
