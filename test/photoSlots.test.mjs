import test from "node:test";
import assert from "node:assert/strict";
import { canStorePhoto, canUploadMore, cleanSlots, distinctPhotos, SLOTS_DEFAULT, SLOTS_MAX, slotRules } from "../lib/photoSlotsCore.js";

test("the admin's number: blank = default, whole numbers 1..500, anything else is refused", () => {
  assert.equal(cleanSlots(""), null);
  assert.equal(cleanSlots("  "), null);
  assert.equal(cleanSlots(null), null);
  assert.equal(cleanSlots("100"), 100);
  assert.equal(cleanSlots(1), 1);
  assert.equal(cleanSlots(SLOTS_MAX), SLOTS_MAX);
  for (const bad of [0, -1, 1.5, "abc", SLOTS_MAX + 1, NaN, {}, [], true]) assert.equal(cleanSlots(bad), undefined, String(bad));
});

test("slots are off until the admin switches them on, and the shop's own number beats the shared one", () => {
  assert.deepEqual(slotRules(null, {}), { on: false, limit: SLOTS_DEFAULT });
  assert.deepEqual(slotRules(null, undefined), { on: false, limit: 50 });
  assert.deepEqual(slotRules(null, { slotsOn: true, slots: null }), { on: true, limit: 50 });
  assert.deepEqual(slotRules(null, { slotsOn: true, slots: 30 }), { on: true, limit: 30 });
  assert.deepEqual(slotRules(100, { slotsOn: true, slots: 30 }), { on: true, limit: 100 });
  assert.equal(slotRules(100, { slotsOn: false, slots: 30 }).on, false); // a shop's number alone never switches it on
});

test("distinct photos ignore blanks and repeats", () => {
  assert.deepEqual(distinctPhotos(["a", "a", "", null, undefined, "b", 5]), ["a", "b"]);
  assert.deepEqual(distinctPhotos(null), []);
});

test("a new photo needs a free slot; an earlier photo never does; nothing is limited while off", () => {
  const rules = { on: true, limit: 3 };
  assert.equal(canStorePhoto(rules, ["a", "b"], "c"), true); // 2 of 3 used: room for one more
  assert.equal(canStorePhoto(rules, ["a", "b", "c"], "d"), false); // full
  assert.equal(canStorePhoto(rules, ["a", "b", "c"], "b"), true); // an earlier photo on another product costs nothing
  assert.equal(canStorePhoto(rules, ["a", "a", "a"], "z"), true); // three products sharing one photo use ONE slot
  assert.equal(canStorePhoto(rules, ["a", "b", "c"], null), true); // a product without a photo needs no slot
  assert.equal(canStorePhoto({ on: false, limit: 1 }, ["a", "b", "c"], "d"), true);
  assert.equal(canUploadMore(rules, ["a", "b"]), true);
  assert.equal(canUploadMore(rules, ["a", "b", "c"]), false);
  assert.equal(canUploadMore(rules, ["a", "b", "c"].slice(1)), true); // deleting one frees its slot
  assert.equal(canUploadMore({ on: false, limit: 1 }, ["a", "b"]), true);
});
