import test from "node:test";
import assert from "node:assert/strict";
import { buildMessage, buildReminder, cleanPushInput, PUSH_SLOTS, pickForSlot, reminderAction, reminderTime, slotById, stableIndex, whyNoPick } from "../lib/nearbyPushCore.js";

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

test("buildMessage: the discount and product lead the title; text, link, picture and buttons come with it", () => {
  const veg = (n, o) => deal(n, "vegetables", { id: "a".repeat(24), ...o });
  const pick = pickForSlot({ shops: [{ ...shop("raj", 23.001, 72.5, [veg("Tomato 1kg", { imageUrl: "https://x.test/t.jpg" })]) }, shop("amit", 23.002, 72.5, [veg("Onion")])], at, category: "vegetables", seed: "a", now: NOW });
  const en = buildMessage({ lang: "en", slot: slotById("morning"), pick, day: "2026-03-10" });
  assert.match(en.title, /^🥬 20% off · (Tomato 1kg|Onion)$/);
  assert.match(en.body, /^Fresh vegetables near you\n/);
  assert.match(en.body, /m\n/);
  assert.match(en.body, /₹40 \(was ₹50\)/);
  assert.match(en.body, /2 shops near you have deals/);
  assert.match(en.url, /^\/nearby\/shop\/(raj|amit)\?src=push$/);
  assert.equal(en.tag, "nb-morning-2026-03-10");
  assert.match(en.image, /^\/api\/nearby\/pushimg\/a{24}\?v=[a-z0-9]+$/);
  assert.deepEqual(en.actions.map((x) => x.action), ["view", "dir"]);
  assert.match(en.dir, /^https:\/\/www\.google\.com\/maps\/dir\//);
  assert.ok(JSON.stringify(en).length < 3000, "well inside the 4 KB a notification may carry");
  const hi = buildMessage({ lang: "hi", slot: slotById("morning"), pick, day: "2026-03-10" });
  assert.match(hi.title, /20% छूट/);
  assert.match(hi.body, /सब्ज़ियाँ/);
  assert.equal(hi.actions[0].title, "ऑफर देखें");
  assert.match(buildMessage({ lang: "gu", slot: slotById("dinner"), pick, day: "d" }).body, /ડિનર/);
  assert.match(buildMessage({ lang: "xx", slot: slotById("lunch"), pick, day: "d" }).body, /Lunch/);
  // No discount on the product: the kind of deal leads, as before. A long name is cut so the title stays readable.
  const plain = pickForSlot({ shops: [shop("raj", 23.001, 72.5, [veg("Potato", { percent: null })])], at, category: "vegetables", seed: "a", now: NOW });
  assert.match(buildMessage({ lang: "en", slot: slotById("morning"), pick: plain, day: "d" }).title, /Fresh vegetables near you/);
  const long = pickForSlot({ shops: [shop("raj", 23.001, 72.5, [veg("Extra long product name that goes on and on and on forever")])], at, category: "vegetables", seed: "a", now: NOW });
  assert.ok([...buildMessage({ lang: "en", slot: slotById("morning"), pick: long, day: "d" }).title].length <= 52);
  // A product with no id still sends, with its own photo.
  const noId = pickForSlot({ shops: [shop("raj", 23.001, 72.5, [deal("Tomato", "vegetables", { imageUrl: "https://x.test/t.jpg" })])], at, category: "vegetables", seed: "a", now: NOW });
  assert.equal(buildMessage({ lang: "en", slot: slotById("morning"), pick: noId, day: "d" }).image, "https://x.test/t.jpg");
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

test("whyNoPick: tells the admin why a phone got nothing (no shop near, shops closed, or no live deal)", () => {
  const far = shop("far", 23.1, 72.5, [deal("tomato", "vegetables")]);
  const closed = shop("closed", 23.001, 72.5, [deal("onion", "vegetables")], { o: "10:00", c: "20:00", x: null });
  const openNoDeal = shop("fashion", 23.002, 72.5, [deal("kurti", "fashion")]);
  assert.equal(whyNoPick({ shops: [far], at, category: "vegetables", now: NOW }), "noShop");
  assert.equal(whyNoPick({ shops: [], at, category: "vegetables", now: NOW }), "noShop");
  assert.equal(whyNoPick({ shops: [far, closed], at, category: "vegetables", now: NOW }), "closed");
  assert.equal(whyNoPick({ shops: [closed, openNoDeal], at, category: "vegetables", now: NOW }), "noDeal");
});
