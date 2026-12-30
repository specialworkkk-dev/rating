// Rules behind bugs found by trying the apps as a customer, a shop owner and the admin.
import test from "node:test";
import assert from "node:assert/strict";
import { matchesQuery, parseMapsPoint, percentFrom, queryWords, tidySlug } from "../lib/dealsCore.js";
import { searchWord } from "../lib/dealsArea.js";
import { csvCell } from "../lib/dealsBillingCore.js";
import { cleanKeep } from "../lib/dealsUpdateCore.js";
import { todaysPick } from "../lib/nearbyUi.js";
import { cleanPhoneNative } from "../lib/phone.js";
import { endOfPlanDay, paidUntilAfter } from "../lib/shopInput.js";

test("search: punctuation, units, other apostrophes and hyphens, emoji", () => {
  for (const [typed, name] of [["tomato.", "Tomato"], ["tomato,", "Tomato"], ["Tomato 1kg", "Tomato 1 kg"], ["500ml", "Oil 500 ml"], ["men’s", "Men's shirt"], ["men's", "Men’s shirt"], ["T‑shirt", "T-shirt"], ["tomato 🍅", "Tomato"]]) {
    assert.ok(matchesQuery(typed, name), `"${typed}" finds "${name}"`);
    assert.match(name, new RegExp(searchWord(typed), "i"), `the database is asked in a way that finds "${name}" for "${typed}"`);
  }
  assert.deepEqual(queryWords("C++ 50%"), ["c++", "50%"]);
  assert.equal(matchesQuery(".", "Tomato"), false);
});

test("a discount is never shown as 100% off", () => {
  assert.equal(percentFrom(999, 1), 99);
  assert.equal(percentFrom(1000, 700), 30);
});

test("phone numbers on the lari and admin screens", () => {
  assert.equal(cleanPhoneNative("(+91) 98765 43210").value, "+91 98765 43210");
  assert.equal(cleanPhoneNative("\u202a+91 98765 43210\u202c").value, "+91 98765 43210");
  assert.ok(cleanPhoneNative("987654321").error, "a mobile with a digit missing");
  assert.ok(cleanPhoneNative("+91 98765 4321").error);
  assert.equal(cleanPhoneNative("079 2658 1234").value, "07926581234");
});

test("Keep for tomorrow sends only the last day", () => {
  const now = new Date("2026-12-29T10:00:00+05:30");
  assert.deepEqual(Object.keys(cleanKeep({ endsOn: "2026-12-30", newPrice: 5 }, now).data), ["endsAt"]);
  assert.ok(cleanKeep({ endsOn: "2026-12-28" }, now).error);
});

test("a paid or trial period runs to the end of its last day in India", () => {
  assert.equal(paidUntilAfter(new Date("2026-12-29T09:00:00Z"), 1).toISOString(), "2027-01-29T18:29:59.999Z");
  assert.equal(paidUntilAfter(new Date("2027-01-31T06:00:00Z"), 1).toISOString(), "2027-02-28T18:29:59.999Z");
  assert.equal(endOfPlanDay(new Date("2026-12-29T20:00:00Z")).toISOString(), "2026-12-30T18:29:59.999Z"); // already the 30th in India
});

test("Google Maps search and place links", () => {
  assert.deepEqual(parseMapsPoint("https://www.google.com/maps/search/23.0225,+72.5714?entry=tts"), { lat: 23.0225, lng: 72.5714 });
  assert.deepEqual(parseMapsPoint("https://www.google.com/maps/place/23.0225,72.5714"), { lat: 23.0225, lng: 72.5714 });
});

test("phone numbers in the overdue file have no apostrophe", () => {
  assert.equal(csvCell("+91 98765 43210"), "+91 98765 43210");
  assert.equal(csvCell("+1"), "'+1");
});

test("a shared link with something stuck to its end", () => {
  for (const s of ["sharma-sweets.", "sharma-sweets)", "Sharma-Sweets", "sharma-sweets%20", "sharma-sweets%E0%A5%A4"]) assert.equal(tidySlug(s), "sharma-sweets", s);
});

test("no Today's pick for a shop far away", () => {
  const shop = (distanceKm) => [{ name: "A", distanceKm, deals: [{ id: "1", endsAt: new Date(Date.now() + 9 * 864e5).toISOString(), percent: 10 }] }];
  assert.equal(todaysPick(shop(772)), null);
  assert.equal(todaysPick(shop(3))?.reason, "near");
});
