import assert from "node:assert/strict";
import test from "node:test";
import { parseNewVendor } from "../lib/lariVendor.js";

const good = { name: "Sitaram Sabji Cart", phone: "98765 43210", place: "23.0300, 72.5200", area: "Satellite, Ahmedabad", password: "407186" };
const opts = { today: "2026-12-28", randomDigits: () => "12345" };

test("a complete form makes an ACTIVE shop with no end date, so the 15-day trial can never take its products off", () => {
  const r = parseNewVendor({ ...good, limit: "6", fee: "1500", due: "2027-01-05", helpPhone: "98000 11111" }, opts);
  assert.ok(!r.error, r.error);
  assert.equal(r.shop.status, "active");
  assert.equal(r.shop.trialEndsAt, undefined);
  assert.equal(r.shop.paidUntil, undefined);
  assert.equal(r.shop.monthlyPrice, 0);
  assert.equal(r.shop.slug, "sitaram-sabji-cart");
  assert.equal(r.shop.publicPhone, "+91 98765 43210");
  assert.equal(r.shop.contactPhone, "+91 98765 43210");
  assert.equal(r.shop.dealsLimit, 6);
  assert.equal(r.shop.dealsFee, 1500);
  assert.equal(r.shop.dealsDue, "2027-01-05");
  assert.deepEqual(r.shop.dealsLocation, { lat: 23.03, lng: 72.52, area: "Satellite, Ahmedabad", address: "" });
  assert.equal(r.password, "407186");
  assert.equal(r.helpPhone, "+91 98000 11111");
});

test("a price without a date gets a date one month from today; no price means none of the two", () => {
  assert.equal(parseNewVendor({ ...good, fee: "1200" }, opts).shop.dealsDue, "2027-01-28");
  const none = parseNewVendor(good, opts);
  assert.equal(none.shop.dealsFee, undefined);
  assert.equal(none.shop.dealsDue, undefined);
  assert.equal(none.shop.dealsLimit, 5); // the starting limit when none is typed
});

test("a Hindi or Gujarati name gets a short numbered link name", () => {
  const r = parseNewVendor({ ...good, name: "સીતારામ શાક", slug: "" }, opts);
  assert.equal(r.shop.slug, "lari-12345");
  assert.equal(r.shop.name, "સીતારામ શાક");
});

test("what is missing or wrong is named", () => {
  assert.match(parseNewVendor({ ...good, phone: "" }, opts).error, /phone/i);
  assert.match(parseNewVendor({ ...good, phone: "12" }, opts).error, /Vendor phone/);
  assert.match(parseNewVendor({ ...good, name: "A" }, opts).error, /name/i);
  assert.match(parseNewVendor({ ...good, place: "hello" }, opts).error, /couldn’t find the place/);
  assert.match(parseNewVendor({ ...good, area: "" }, opts).error, /area/i);
  assert.match(parseNewVendor({ ...good, place: "5, 5" }, opts).error, /India/);
  assert.match(parseNewVendor({ ...good, limit: "0" }, opts).error, /limit/);
  assert.match(parseNewVendor({ ...good, limit: "51" }, opts).error, /limit/);
  assert.match(parseNewVendor({ ...good, fee: "abc" }, opts).error, /monthly price/);
  assert.match(parseNewVendor({ ...good, due: "2027-02-31", fee: "100" }, opts).error, /due date/);
  assert.match(parseNewVendor({ ...good, password: "12345678" }, opts).error, /.+/);
  assert.match(parseNewVendor({ ...good, password: "abc" }, opts).error, /at least 6/);
  assert.match(parseNewVendor({ ...good, helpPhone: "xx" }, opts).error, /Help phone/);
});

test("Gujarati digits in the phone work", () => {
  const r = parseNewVendor({ ...good, phone: "૯૮૭૬૫ ૪૩૨૧૦" }, opts);
  assert.equal(r.shop.publicPhone, "+91 98765 43210");
});
