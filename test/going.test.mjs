import test from "node:test";
import assert from "node:assert/strict";
import { goRate, kindSeries, shopTotals, sum, topShops } from "../lib/goingCore.js";

const keys = ["2026-01-01", "2026-01-02", "2026-01-03"];

test("kindSeries gives one number per day, zero when nothing", () => {
  const rows = [{ day: "2026-01-02", kind: "directions", n: 4 }, { day: "2026-01-02", kind: "call", n: 9 }, { day: "2026-01-03", kind: "directions", n: 1 }];
  assert.deepEqual(kindSeries(rows, keys, "directions"), [0, 4, 1]);
  assert.deepEqual(kindSeries(rows, keys, "open"), [0, 0, 0]);
  assert.equal(sum(kindSeries(rows, keys, "call")), 9);
});

test("shopTotals and topShops rank by directions, then calls, then opens", () => {
  const t = shopTotals([
    { shopId: "a", kind: "directions", n: 3 }, { shopId: "a", kind: "open", n: 10 },
    { shopId: "b", kind: "directions", n: 3 }, { shopId: "b", kind: "call", n: 2 },
    { shopId: "c", kind: "open", n: 50 },
    { shopId: "d", kind: "directions", n: 7 },
    { shopId: "e", kind: "weird", n: 5 },
  ]);
  assert.equal(t.length, 5);
  const top = topShops(t, 3);
  assert.deepEqual(top.map((x) => x.shopId), ["d", "b", "a"]); // c (only opens) and e are left out of the top
  assert.deepEqual(topShops(t, 10).map((x) => x.shopId), ["d", "b", "a"]);
});

test("goRate", () => {
  assert.equal(goRate(0, 3, 1), null);
  assert.equal(goRate(10, 2, 1), 30);
  assert.equal(goRate(2, 5, 5), 100);
});
