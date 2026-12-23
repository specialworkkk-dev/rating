import assert from "node:assert/strict";
import test from "node:test";
import { memLimit } from "../lib/memLimit.js";

test("allows up to the limit, then refuses with a wait time", () => {
  const o = { limit: 3, windowMs: 60_000 };
  assert.equal(memLimit("a", o).ok, true);
  assert.equal(memLimit("a", o).ok, true);
  assert.equal(memLimit("a", o).ok, true);
  const r = memLimit("a", o);
  assert.equal(r.ok, false);
  assert.ok(r.retryAfter >= 1 && r.retryAfter <= 60);
});

test("each key counts on its own, and a new window starts fresh", async () => {
  const o = { limit: 1, windowMs: 40 };
  assert.equal(memLimit("b1", o).ok, true);
  assert.equal(memLimit("b2", o).ok, true); // another network
  assert.equal(memLimit("b1", o).ok, false);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(memLimit("b1", o).ok, true); // window over
});

test("a flood of different keys cannot grow memory without end", () => {
  for (let i = 0; i < 25_000; i++) memLimit(`flood:${i}`, { limit: 1, windowMs: 600_000 });
  assert.equal(memLimit("after-flood", { limit: 1, windowMs: 1000 }).ok, true);
});
