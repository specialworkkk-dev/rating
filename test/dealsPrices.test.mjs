import assert from "node:assert/strict";
import test from "node:test";
import { cleanDeal, workOutPrices } from "../lib/dealsCore.js";

test("old + new price gives the percent off", () => {
  assert.deepEqual(workOutPrices({ oldPrice: "1000", newPrice: "700" }), { oldPrice: 1000, newPrice: 700, percent: 30 });
  assert.equal(workOutPrices({ oldPrice: "₹1,299", newPrice: "999" }).percent, 23);
});

test("old price + percent gives the new price", () => {
  const r = workOutPrices({ oldPrice: "1000", percent: "25" });
  assert.equal(r.newPrice, 750);
  assert.equal(r.percent, 25);
  assert.equal(workOutPrices({ oldPrice: "999", percent: "10" }).newPrice, 899.1);
});

test("what is typed wrongly is named with a code the form can translate", () => {
  assert.equal(workOutPrices({ oldPrice: "500", newPrice: "600" }).code, "order");
  assert.equal(workOutPrices({ oldPrice: "500", percent: "99" }).code, "pct");
  assert.equal(workOutPrices({ oldPrice: "abc", newPrice: "5" }).code, "num");
  assert.equal(workOutPrices({ newPrice: "0" }).code, "zero");
  assert.equal(workOutPrices({ oldPrice: "1000" }).code, "none");
  assert.equal(workOutPrices({ oldPrice: "1000", newPrice: "999" }).code, "tiny");
});

test("the save uses exactly the same sums as the live preview", () => {
  const day = "2026-12-24";
  const now = new Date("2026-12-23T06:00:00Z");
  for (const typed of [{ oldPrice: "1000", newPrice: "700" }, { oldPrice: "1000", percent: "30" }, { newPrice: "50" }]) {
    const saved = cleanDeal({ name: "Kurti", endsOn: day, ...typed }, now, 60).data;
    const live = workOutPrices(typed);
    assert.deepEqual({ oldPrice: saved.oldPrice, newPrice: saved.newPrice, percent: saved.percent }, { oldPrice: live.oldPrice, newPrice: live.newPrice, percent: live.percent });
  }
});
