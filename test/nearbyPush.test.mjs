import test from "node:test";
import assert from "node:assert/strict";
import { buildMessage, buildReminder, cleanPushInput, PUSH_SLOTS, pickForSlot, reminderAction, reminderTime, slotById, stableIndex } from "../lib/nearbyPushCore.js";

const NOW = new Date("2026-03-10T07:30:00+05:30");
const deal = (name, category, over = {}) => ({ id: name, name, category, percent: 20, newPrice: 40, oldPrice: 50, endsAt: new Date("2026-03-10T23:59:59+05:30").toISOString(), ...over });
const shop = (slug, lat, lng, deals, hours = null) => ({ slug, name: slug.toUpperCase(), lat, lng, deals, hours, logoUrl: null });
const at = { lat: 23.0, lng: 72.5 };

test("slots: four times a day, each for one topic", () => {
  assert.deepEqual(PUSH_SLOTS.map((s) => s.id), ["morning", "breakfast", "lunch", "dinner"]);
  assert.equal(slotById("lunch").topic, "food");
  assert.equal(slotById("nope"), null);
});

test("pickForSlot: only open, nearby shops with a deal of that type; nothing when none", () => {
  const shops = [
    shop("far", 23.1, 72.5, [deal("tomato", "vegetables")]), // 11 km
    shop("closed", 23.001, 72.5, [deal("onion", "vegetables")], { o: "10:00", c: "20:00", x: null }), // opens at 10: closed at 7:30
    shop("fashion", 23.002, 72.5, [deal("kurti", "fashion")]),
    shop("good", 23.003, 72.5, [deal("potato", "vegetables")]),
  ];
  const p = pickForSlot({ shops, at, category: "vegetables", seed: "a", now: NOW });
  assert.equal(p.shop.slug, "good");
  assert.equal(p.deal.name, "potato");
  assert.equal(pickForSlot({ shops: [shops[0], shops[1], shops[2]], at, category: "vegetables", seed: "a", now: NOW }), null);
  assert.equal(pickForSlot({ shops: [], at, category: "food", seed: "a", now: NOW }), null);
});

test("pickForSlot: the nearest three take turns, the same customer keeps the same pick for the day", () => {
  const shops = ["a", "b", "c", "d"].map((x, i) => shop(x, 23.001 + i * 0.002, 72.5, [deal(`item-${x}`, "food")]));
  const picks = new Set();
  for (let i = 0; i < 60; i++) picks.add(pickForSlot({ shops, at, category: "food", seed: `sub${i}:2026-03-10:lunch`, now: NOW }).shop.slug);
  assert.ok(picks.has("a") && picks.has("b") && picks.has("c"));
  assert.ok(!picks.has("d"), "the fourth-nearest is never used");
  assert.equal(pickForSlot({ shops, at, category: "food", seed: "x", now: NOW }).shop.slug, pickForSlot({ shops, at, category: "food", seed: "x", now: NOW }).shop.slug);
  assert.equal(stableIndex("abc", 0), 0);
});

test("buildMessage: title, body and link in the customer's language", () => {
  const pick = pickForSlot({ shops: [shop("raj", 23.001, 72.5, [deal("Tomato 1kg", "vegetables", { imageUrl: "https://x.test/t.jpg" })]), shop("amit", 23.002, 72.5, [deal("Onion", "vegetables")])], at, category: "vegetables", seed: "s", now: NOW });
  const en = buildMessage({ lang: "en", slot: slotById("morning"), pick, day: "2026-03-10" });
  assert.match(en.title, /Fresh vegetables near you/);
  assert.match(en.body, /m\n/);
  assert.match(en.body, /20% off/);
  assert.match(en.body, /2 shops near you have deals/);
  assert.match(en.url, /^\/nearby\/shop\/(raj|amit)\?src=push$/);
  assert.equal(en.tag, "nb-morning-2026-03-10");
  const hi = buildMessage({ lang: "hi", slot: slotById("morning"), pick, day: "2026-03-10" });
  assert.match(hi.title, /सब्ज़ियाँ/);
  assert.match(buildMessage({ lang: "gu", slot: slotById("dinner"), pick, day: "d" }).title, /ડિનર/);
  assert.match(buildMessage({ lang: "xx", slot: slotById("lunch"), pick, day: "d" }).title, /Lunch/);
});

test("reminderTime: 5 PM on the last day, or soon; never after it ends", () => {
  const ends = "2026-03-10T23:59:59.999+05:30";
  assert.equal(reminderTime(ends, new Date("2026-03-10T09:00:00+05:30")).toISOString(), new Date("2026-03-10T17:00:00+05:30").toISOString());
  const late = reminderTime(ends, new Date("2026-03-10T18:00:00+05:30"));
  assert.ok(late && late > new Date("2026-03-10T18:00:00+05:30") && late < new Date(ends));
  assert.equal(reminderTime(ends, new Date("2026-03-10T23:50:00+05:30")), null);
  assert.equal(reminderTime(ends, new Date("2026-03-11T08:00:00+05:30")), null);
  assert.match(buildReminder({ lang: "en", deal: { id: "1", name: "Jalebi" }, shop: { slug: "s", name: "Raj" } }).body, /Jalebi at Raj ends today/);
});

test("cleanPushInput: topics, rough position and language", () => {
  assert.deepEqual(cleanPushInput({ topics: ["veg", "food", "x", "veg"], lat: 23.07123, lng: 72.5009, lang: "gu" }), { topics: ["veg", "food"], loc: { lat: 23.071, lng: 72.501 }, lang: "gu" });
  assert.equal(cleanPushInput({ topics: [], lat: 0, lng: 0 }).loc, null); // not in India
  assert.equal(cleanPushInput({ lat: "a" }).loc, null);
  assert.deepEqual(cleanPushInput(null), { topics: [], loc: null, lang: "en" });
});

test("reminderAction: sent only when the product really ends today; moved when the owner kept it longer", () => {
  const now = new Date("2026-03-10T11:30:00Z"); // 5 PM India, 10 March
  assert.equal(reminderAction(new Date("2026-03-10T18:29:59.999Z"), now), "send");
  const moved = reminderAction(new Date("2026-03-12T18:29:59.999Z"), now); // now ends 12 March
  assert.ok(moved.at instanceof Date);
  assert.equal(moved.at.toISOString(), "2026-03-12T11:30:00.000Z"); // 5 PM India on the new last day
  assert.equal(reminderAction(new Date("2026-03-10T10:00:00Z"), now), "skip"); // already over
});
