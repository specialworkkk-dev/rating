import assert from "node:assert/strict";
import test from "node:test";
import { cleanDeal, workOutPrices } from "../lib/dealsCore.js";

test("old + new price gives the percent off", () => {
  assert.deepEqual(workOutPrices({ oldPrice: "1000", newPrice: "700" }), { oldPrice: 1000, newPrice: 700, percent: 30 });
  assert.equal(workOutPrices({ oldPrice: "₹1,299", newPrice: "999" }).percent, 23);
});

test("old price + percent gives the new price", () => {
  const r = workOutPrices({ oldPrice: "1000", percent: "25" });
  assert.equal(r.newPrice, 750);
  assert.equal(r.percent, 25);
  assert.equal(workOutPrices({ oldPrice: "999", percent: "10" }).newPrice, 899.1);
});

test("what is typed wrongly is named with a code the form can translate", () => {
  assert.equal(workOutPrices({ oldPrice: "500", newPrice: "600" }).code, "order");
  assert.equal(workOutPrices({ oldPrice: "500", percent: "99" }).code, "pct");
  assert.equal(workOutPrices({ oldPrice: "abc", newPrice: "5" }).code, "num");
  assert.equal(workOutPrices({ newPrice: "0" }).code, "zero");
  assert.equal(workOutPrices({ oldPrice: "1000" }).code, "none");
  assert.equal(workOutPrices({ oldPrice: "1000", newPrice: "999" }).code, "tiny");
});

test("the save uses exactly the same sums as the live preview", () => {
  const day = "2026-12-24";
  const now = new Date("2026-12-23T06:00:00Z");
  for (const typed of [{ oldPrice: "1000", newPrice: "700" }, { oldPrice: "1000", percent: "30" }, { newPrice: "50" }]) {
    const saved = cleanDeal({ name: "Kurti", endsOn: day, ...typed }, now, 60).data;
    const live = workOutPrices(typed);
    assert.deepEqual({ oldPrice: saved.oldPrice, newPrice: saved.newPrice, percent: saved.percent }, { oldPrice: live.oldPrice, newPrice: live.newPrice, percent: live.percent });
  }
});

import { parseMapsPoint } from "../lib/dealsCore.js";

test("parseMapsPoint reads the place out of what an admin pastes", () => {
  assert.deepEqual(parseMapsPoint("https://www.google.com/maps/place/Shop/@23.0300,72.5200,17z/data=!3m1"), { lat: 23.03, lng: 72.52 });
  assert.deepEqual(parseMapsPoint("https://www.google.com/maps?q=23.0301,72.5201"), { lat: 23.0301, lng: 72.5201 });
  assert.deepEqual(parseMapsPoint("https://maps.google.com/?ll=23.1,72.6&z=15"), { lat: 23.1, lng: 72.6 });
  assert.deepEqual(parseMapsPoint("https://www.google.com/maps/place/X/data=!4m2!3d23.0302!4d72.5202"), { lat: 23.0302, lng: 72.5202 });
  assert.deepEqual(parseMapsPoint("  23.0303, 72.5203 "), { lat: 23.0303, lng: 72.5203 });
  assert.deepEqual(parseMapsPoint("23.0303 72.5203"), { lat: 23.0303, lng: 72.5203 });
  assert.equal(parseMapsPoint("https://maps.app.goo.gl/abc123"), null);
  assert.equal(parseMapsPoint("hello"), null);
  assert.equal(parseMapsPoint(null), null);
});

test("Hindi and Gujarati digits are read as the numbers they are", () => {
  assert.deepEqual(workOutPrices({ oldPrice: "१०००", newPrice: "७००" }), { oldPrice: 1000, newPrice: 700, percent: 30 });
  assert.deepEqual(workOutPrices({ oldPrice: "૧૦૦૦", newPrice: "૭૫૦" }), { oldPrice: 1000, newPrice: 750, percent: 25 });
  assert.equal(workOutPrices({ oldPrice: "૪૯૯", percent: "૨૦" }).newPrice, 399.2);
  assert.equal(workOutPrices({ oldPrice: "५००", percent: "२०%" }).newPrice, 400);
});

test("a comma is a thousands mark only where thousands marks go; otherwise it is a decimal comma", () => {
  assert.equal(workOutPrices({ oldPrice: "1,299", newPrice: "999" }).oldPrice, 1299);
  assert.equal(workOutPrices({ oldPrice: "12,50,000", newPrice: "1000" }).oldPrice, 1250000); // India's grouping
  assert.equal(workOutPrices({ oldPrice: "1,234,567", newPrice: "1000" }).oldPrice, 1234567);
  assert.equal(workOutPrices({ oldPrice: "1,23,456", newPrice: "100" }).oldPrice, 123456);
  assert.equal(workOutPrices({ oldPrice: "499,50", newPrice: "300" }).oldPrice, 499.5); // was read as 49,950
  assert.equal(workOutPrices({ oldPrice: "10,5", newPrice: "5" }).oldPrice, 10.5);
  assert.equal(workOutPrices({ oldPrice: "1,2,3", newPrice: "5" }).code, "num");
  assert.equal(workOutPrices({ oldPrice: "49,9500", newPrice: "5" }).code, "num");
});
