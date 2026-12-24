import assert from "node:assert/strict";
import { test } from "node:test";
import { fromDay, numbersFrom } from "../lib/dealsNumbersCore.js";

const NOW = new Date("2026-12-24T10:00:00+05:30");
test("fromDay counts today as one day", () => {
  assert.equal(fromDay(NOW, 1), "2026-12-24");
  assert.equal(fromDay(NOW, 7), "2026-12-18");
  assert.equal(fromDay(NOW, 30), "2026-11-25");
});
test("numbersFrom splits today, yesterday, 7 and 30 days", () => {
  const n = numbersFrom(
    [
      { day: "2026-12-24", kind: "open", n: 42 },
      { day: "2026-12-24", kind: "directions", n: 6 },
      { day: "2026-12-24", kind: "call", n: 3 },
      { day: "2026-12-23", kind: "open", n: 10 },
      { day: "2026-12-18", kind: "open", n: 5 },
      { day: "2026-12-17", kind: "open", n: 7 }, // 8 days ago: in the month, not the week
      { day: "2026-11-24", kind: "open", n: 99 }, // 31 days ago: out
      { day: "2026-12-25", kind: "open", n: 99 }, // tomorrow: out
      { day: "2026-12-24", kind: "share", n: 99 }, // not a counted kind
      { day: "2026-12-24", kind: "call", n: -4 },
    ],
    NOW
  );
  assert.deepEqual(n.today, { open: 42, directions: 6, call: 3 });
  assert.deepEqual(n.yesterday, { open: 10, directions: 0, call: 0 });
  assert.deepEqual(n.week, { open: 57, directions: 6, call: 3 });
  assert.deepEqual(n.month, { open: 64, directions: 6, call: 3 });
  assert.equal(n.any, true);
});
test("no taps at all", () => {
  const n = numbersFrom([], NOW);
  assert.equal(n.any, false);
  assert.deepEqual(n.today, { open: 0, directions: 0, call: 0 });
  assert.equal(numbersFrom(null, NOW).any, false);
});
test("a day late in the evening (India) is still today", () => {
  const late = new Date("2026-12-24T23:50:00+05:30");
  assert.equal(numbersFrom([{ day: "2026-12-24", kind: "open", n: 1 }], late).today.open, 1);
});
