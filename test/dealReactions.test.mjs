import assert from "node:assert/strict";
import test from "node:test";
import { reactionId, REACT_KINDS, tally } from "../lib/dealReactionsCore.js";

test("a like is one per person until un-liked; a click or share is one per person per day", () => {
  assert.equal(reactionId("D1", "like", "2026-12-23", "w"), "D1:like:w");
  assert.equal(reactionId("D1", "like", "2026-12-24", "w"), "D1:like:w"); // the next day it is still the same like
  assert.equal(reactionId("D1", "unlike", "2026-12-24", "w"), "D1:like:w"); // un-like removes exactly that record
  assert.equal(reactionId("D1", "click", "2026-12-23", "w"), "D1:click:2026-12-23:w");
  assert.notEqual(reactionId("D1", "click", "2026-12-23", "w"), reactionId("D1", "click", "2026-12-24", "w"));
  assert.notEqual(reactionId("D1", "share", "2026-12-23", "w"), reactionId("D1", "click", "2026-12-23", "w"));
  assert.notEqual(reactionId("D1", "click", "2026-12-23", "w"), reactionId("D2", "click", "2026-12-23", "w"));
  assert.equal(reactionId("D1", "hack", "2026-12-23", "w"), null);
  assert.deepEqual(REACT_KINDS, ["like", "unlike", "share", "click", "directions"]);
  assert.equal(reactionId("D1", "directions", "2026-12-23", "w"), "D1:directions:2026-12-23:w"); // the map, from this product: once a day
});

test("tally gives every asked-for product its numbers, zeros when nobody did anything", () => {
  const rows = [{ _id: { d: "A", k: "like" }, n: 3 }, { _id: { d: "A", k: "click" }, n: 10 }, { _id: { d: "B", k: "share" }, n: 2 }, { _id: { d: "GONE", k: "like" }, n: 9 }, { _id: { d: "A", k: "weird" }, n: 5 }];
  assert.deepEqual(tally(["A", "B", "C"], rows), { A: { likes: 3, shares: 0, clicks: 10 }, B: { likes: 0, shares: 2, clicks: 0 }, C: { likes: 0, shares: 0, clicks: 0 } });
});
