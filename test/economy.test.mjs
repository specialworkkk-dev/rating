import test from "node:test";
import assert from "node:assert/strict";
import { bodyMemoMs, ECO_ON_PERCENT, economyState, freshMs, listCacheSeconds } from "../lib/economyCore.js";
import { cleanEvent, MAX_EVENTS, parseBeacon } from "../lib/nearbyEventsCore.js";

test("economy mode is off until the admin switches something on", () => {
  assert.deepEqual(economyState(), { on: false, why: "" });
  assert.deepEqual(economyState({ percent: 99 }), { on: false, why: "" });
  assert.deepEqual(economyState({ auto: false, manual: false, percent: 100 }), { on: false, why: "" });
});

test("automatic economy mode starts at the line and not before", () => {
  assert.equal(economyState({ auto: true, percent: ECO_ON_PERCENT - 0.1 }).on, false);
  assert.deepEqual(economyState({ auto: true, percent: ECO_ON_PERCENT }), { on: true, why: "auto" });
});

test("the manual switch forces it on whatever the usage is", () => {
  assert.deepEqual(economyState({ manual: true, percent: 0 }), { on: true, why: "manual" });
  assert.equal(economyState({ manual: true, auto: true, percent: 95 }).why, "manual");
});

test("economy mode makes everything last longer, never shorter", () => {
  for (const k of ["page", "back", "flags"]) assert.ok(freshMs(k, true) > freshMs(k, false));
  assert.ok(listCacheSeconds(true).shared > listCacheSeconds(false).shared);
  assert.ok(listCacheSeconds(true).max > listCacheSeconds(false).max);
  assert.ok(bodyMemoMs(true) > bodyMemoMs(false));
  assert.equal(freshMs("page", false), 120_000); // two minutes normally
});

const AD = "a".repeat(24);
const DEAL = "0123456789abcdef01234567";

test("beacon events: valid ones pass, bad ones are dropped quietly", () => {
  assert.deepEqual(cleanEvent(["v"]), ["v"]);
  assert.deepEqual(cleanEvent(["t", "sharma-sweets", "directions"]), ["t", "sharma-sweets", "directions"]);
  assert.deepEqual(cleanEvent(["r", DEAL, "share"]), ["r", DEAL, "share"]);
  assert.deepEqual(cleanEvent(["a", AD, "view"]), ["a", AD, "view"]);
  for (const bad of [null, 5, "v", [], [1], ["x"], ["t", "Bad Slug!", "open"], ["t", "ok", "nope"], ["t", "a".repeat(61), "open"], ["r", "zz", "like"], ["r", DEAL, "view"], ["a", "short", "view"], ["a", AD, "like"], ["t", { $gt: "" }, "open"]]) {
    assert.equal(cleanEvent(bad), null, JSON.stringify(bad));
  }
});

test("beacon body: the phone id must look right, repeats are removed and the size is capped", () => {
  const d = "abcdef0123456789abcdef";
  const r = parseBeacon({ d, e: [["v"], ["v"], ["t", "shop-a", "open"], ["t", "shop-a", "open"], ["bad"], ["a", AD, "click"]] });
  assert.equal(r.d, d);
  assert.deepEqual(r.events, [["v"], ["t", "shop-a", "open"], ["a", AD, "click"]]);
  assert.equal(parseBeacon({ d: "short", e: [["v"]] }).d, null);
  assert.deepEqual(parseBeacon({ d, e: "nope" }).events, []);
  assert.deepEqual(parseBeacon(null), { d: null, events: [] });
  const many = Array.from({ length: 200 }, (_, i) => ["t", `shop-${i}`, "open"]);
  assert.equal(parseBeacon({ d, e: many }).events.length, MAX_EVENTS);
});
