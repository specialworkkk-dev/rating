// Run with: npm test
import assert from "node:assert/strict";
import test from "node:test";
import { cleanMilestones, crossedMilestones, MAX_MILESTONES, publicMilestones } from "../lib/coinMilestonesCore.js";

const row = (o = {}) => ({ scans: 100000, title: "1 lakh scans!", message: "Thank you", kind: "fireworks", bonusRbt: 50000, ...o });

test("a good milestone is cleaned and gets an id", () => {
  const { value, error } = cleanMilestones([row({ scans: "1,00,000", bonusRbt: "50000", txUrl: "bscscan.com/tx/0xabc" })]);
  assert.equal(error, undefined);
  assert.equal(value[0].scans, 100000);
  assert.equal(value[0].bonusRbt, 50000);
  assert.equal(value[0].txUrl, "https://bscscan.com/tx/0xabc");
  assert.match(value[0]._id, /^[0-9a-f]{10}$/);
});

test("list is sorted by scans, empty bonus means none", () => {
  const { value } = cleanMilestones([row({ scans: 500, bonusRbt: "" }), row({ scans: 100 })]);
  assert.deepEqual(value.map((m) => m.scans), [100, 500]);
  assert.equal(value[1].bonusRbt, 0);
});

test("bad input is refused", () => {
  for (const bad of [
    row({ scans: 0 }), row({ scans: -5 }), row({ scans: 1.5 }), row({ scans: "abc" }), row({ scans: 2e9 }),
    row({ title: "  " }), row({ kind: "nuke" }), row({ bonusRbt: -1 }), row({ bonusRbt: 1.5 }), row({ bonusRbt: "x" }),
    row({ txUrl: "javascript:alert(1)" }), row({ txUrl: "javascript:1" }), row({ txUrl: "ftp://x.y/z" }),
  ]) assert.ok(cleanMilestones([bad]).error, JSON.stringify(bad));
  assert.ok(cleanMilestones("nope").error);
  assert.ok(cleanMilestones([null]).error);
  assert.ok(cleanMilestones(Array.from({ length: MAX_MILESTONES + 1 }, (_, i) => row({ scans: i + 1 }))).error);
});

test("two milestones can't share a scan number", () => {
  assert.ok(cleanMilestones([row(), row({ title: "again" })]).error);
});

test("text is plain: control characters and long text are cut", () => {
  const { value } = cleanMilestones([row({ title: "A\u0000B\n" + "x".repeat(100), message: "m".repeat(500) })]);
  assert.ok(value[0].title.length <= 40 && !/[\u0000-\u001f]/.test(value[0].title));
  assert.ok(value[0].message.length <= 140);
});

test("a milestone that already happened keeps its scan number and date", () => {
  const at = new Date("2027-01-01T00:00:00Z");
  const existing = [{ _id: "abc", scans: 100000, reachedAt: at, reachedScans: 100123 }];
  const { value } = cleanMilestones([row({ id: "abc", scans: 5, title: "New title", bonusRbt: 7 })], existing);
  assert.equal(value[0]._id, "abc");
  assert.equal(value[0].scans, 100000); // not moved
  assert.equal(value[0].title, "New title"); // text can still be edited
  assert.equal(value[0].reachedAt, at);
  assert.equal(value[0].reachedScans, 100123);
  // an id that is not saved is never trusted
  assert.notEqual(cleanMilestones([row({ id: "zzz" })], existing).value[0]._id, "zzz");
});

test("saving a goal twice (second time without its id) never makes a new goal", () => {
  const at = new Date("2027-01-01T00:00:00Z");
  const existing = [{ _id: "abc", scans: 1000, reachedAt: at, reachedScans: 1010 }];
  const { value } = cleanMilestones([row({ scans: 1000, title: "Edited" })], existing); // no id sent
  assert.equal(value[0]._id, "abc");
  assert.equal(value[0].reachedAt, at);
  // a goal that has NOT happened is not adopted
  const waiting = [{ _id: "w", scans: 1000 }];
  assert.notEqual(cleanMilestones([row({ scans: 1000 })], waiting).value[0]._id, "w");
});

test("crossed: only unreached goals at or below the total, smallest first", () => {
  const ms = [
    { _id: "a", scans: 1000 }, { _id: "b", scans: 100 }, { _id: "c", scans: 50, reachedAt: new Date() }, { _id: "d", scans: 5000 },
  ];
  assert.deepEqual(crossedMilestones(ms, 1000).map((m) => m._id), ["b", "a"]);
  assert.deepEqual(crossedMilestones(ms, 99), []);
  assert.deepEqual(crossedMilestones(ms, NaN), []);
  assert.deepEqual(crossedMilestones(null, 10), []);
});

test("public view: null when off or empty, no ids, ✓ link only once reached", () => {
  assert.equal(publicMilestones(false, [{ scans: 1 }], 5), null);
  assert.equal(publicMilestones(true, [], 5), null);
  const at = new Date("2027-01-01T00:00:00Z");
  const out = publicMilestones(true, [
    { _id: "x", scans: 200, title: "B", bonusRbt: 9, txUrl: "https://t/x" },
    { _id: "y", scans: 100, title: "A", bonusRbt: 5, txUrl: "https://t/y", reachedAt: at },
  ], 150.4);
  assert.equal(out.scans, 150);
  assert.deepEqual(out.goals.map((g) => g.scans), [100, 200]);
  assert.equal(out.goals[0].reached, true);
  assert.equal(out.goals[0].txUrl, "https://t/y");
  assert.equal(out.goals[1].txUrl, null); // not shown before it happened
  assert.ok(!JSON.stringify(out).includes('"_id"'));
});

test("a goal waiting for approval keeps its mark when the list is saved, unless the number changes", () => {
  const existing = [{ _id: "a1", scans: 1000, title: "T", kind: "fireworks", bonusRbt: 0, txUrl: "", pendingAt: new Date("2027-01-01"), pendingScans: 1200 }];
  const row = { id: "a1", scans: 1000, title: "T", message: "", kind: "fireworks", bonusRbt: 0, txUrl: "" };
  const kept = cleanMilestones([row], existing).value[0];
  assert.equal(String(kept.pendingAt), String(existing[0].pendingAt));
  assert.equal(kept.pendingScans, 1200);
  const moved = cleanMilestones([{ ...row, scans: 5000 }], existing).value[0];
  assert.equal(moved.pendingAt, undefined); // a different target is a new question
  assert.equal(moved._id, "a1");
});
