import assert from "node:assert/strict";
import test from "node:test";
import { afterFail, helpWanted, LOCK_AFTER, LOCK_SECONDS, secondsLeft } from "../lib/dealsLockoutCore.js";

test("the box locks on the 5th wrong password and on every one after it, for 30 seconds", () => {
  const now = 1_000_000;
  let fails = 0;
  const log = [];
  for (let i = 1; i <= 12; i++) {
    const r = afterFail(fails, now);
    fails = r.fails;
    log.push([r.fails, r.until]);
  }
  assert.equal(LOCK_AFTER, 5);
  assert.equal(LOCK_SECONDS, 30);
  assert.deepEqual(log.filter(([, u]) => u).map(([n]) => n), [5, 6, 7, 8, 9, 10, 11, 12], "locks at the 5th and again at every wrong try after it");
  assert.equal(log[4][1], now + 30_000);
  assert.equal(log[3][1], null, "the 4th wrong try does not lock");
});

test("the help number is wanted from the 5th wrong try on, not before", () => {
  assert.equal(helpWanted(0), false);
  assert.equal(helpWanted(4), false);
  assert.equal(helpWanted(5), true);
  assert.equal(helpWanted(9), true);
  assert.equal(helpWanted(undefined), false);
});

test("seconds left counts down and never goes negative", () => {
  const now = 5_000;
  assert.equal(secondsLeft(now + 30_000, now), 30);
  assert.equal(secondsLeft(now + 29_001, now), 30, "a started second counts as a whole one");
  assert.equal(secondsLeft(now + 1, now), 1);
  assert.equal(secondsLeft(now, now), 0);
  assert.equal(secondsLeft(now - 10, now), 0);
  assert.equal(secondsLeft(null, now), 0);
  assert.equal(secondsLeft(new Date(now + 2_500), now), 3);
});
