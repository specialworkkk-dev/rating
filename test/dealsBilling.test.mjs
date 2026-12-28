import assert from "node:assert/strict";
import test from "node:test";
import { addDays, addMonths, chargeDays, cleanDealsDays, cleanDealsPrice, csvCell, dayDiff, describe, fmtRs, isMonthKey, monthRange, rulesFor, summarize } from "../lib/dealsBillingCore.js";

test("day maths works across months, years and leap days", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(dayDiff("2026-12-22", "2026-12-28"), 6);
  assert.equal(dayDiff("2026-12-22", "2026-12-22"), 0);
});

test("months: ranges, neighbours, keys", () => {
  assert.deepEqual(monthRange("2026-02"), { start: "2026-02-01", end: "2026-02-28" });
  assert.deepEqual(monthRange("2028-02"), { start: "2028-02-01", end: "2028-02-29" });
  assert.deepEqual(monthRange("2026-12"), { start: "2026-12-01", end: "2026-12-31" });
  assert.equal(addMonths("2026-12", 1), "2027-01");
  assert.equal(addMonths("2026-01", -1), "2025-12");
  assert.ok(isMonthKey("2026-12") && !isMonthKey("2026-13") && !isMonthKey("2026-00") && !isMonthKey("26-12") && !isMonthKey(null) && !isMonthKey("2026-1"));
});

test("days limit: whole 1–60, blank means the shared rule, nonsense is refused", () => {
  assert.equal(cleanDealsDays("7"), 7);
  assert.equal(cleanDealsDays(60), 60);
  assert.equal(cleanDealsDays(""), null);
  assert.equal(cleanDealsDays(null), null);
  for (const bad of [0, 61, -1, 1.5, "x", "7 days", NaN, [], {}, true]) assert.equal(cleanDealsDays(bad), undefined, String(bad));
});

test("price: 0–1000 rupees, two decimals at most, blank means the shared price", () => {
  assert.equal(cleanDealsPrice("5"), 5);
  assert.equal(cleanDealsPrice("₹2.5"), 2.5);
  assert.equal(cleanDealsPrice(0), 0);
  assert.equal(cleanDealsPrice("1.234"), 1.23);
  assert.equal(cleanDealsPrice(""), null);
  for (const bad of [-1, 1001, "x", NaN, Infinity, [], {}, true]) assert.equal(cleanDealsPrice(bad), undefined, String(bad));
});

test("a shop's own value wins, then the shared one, then the default", () => {
  assert.deepEqual(rulesFor({ dealsMaxDays: 3, dealsPrice: 0 }, { maxDays: 10, price: 5 }), { maxDays: 3, price: 0 }); // 0 is a real value, not "blank"
  assert.deepEqual(rulesFor({}, { maxDays: 10, price: 5 }), { maxDays: 10, price: 5 });
  assert.deepEqual(rulesFor({}, { maxDays: null, price: null }), { maxDays: 60, price: 0 });
  assert.deepEqual(rulesFor(null, null), { maxDays: 60, price: 0 });
});

const L = (from, to, extra = {}) => ({ shopId: "a", price: 5, from, to, hides: [], ...extra });

test("charged days: the day it was added counts, and only days inside the month", () => {
  assert.equal(chargeDays(L("2026-12-22", "2026-12-28"), "2026-12-01", "2026-12-31"), 7); // 22..28
  assert.equal(chargeDays(L("2026-12-22", "2026-12-22"), "2026-12-01", "2026-12-31"), 1); // listed and removed the same day
  assert.equal(chargeDays(L("2026-12-28", "2027-01-03"), "2026-12-01", "2026-12-31"), 4); // 28..31
  assert.equal(chargeDays(L("2026-12-28", "2027-01-03"), "2027-01-01", "2027-01-31"), 3); // 1..3
  assert.equal(chargeDays(L("2026-11-01", "2026-11-05"), "2026-12-01", "2026-12-31"), 0);
  assert.equal(chargeDays(L("2026-12-20", "2026-12-30"), "2026-12-01", "2026-12-22"), 3); // this month so far: up to today
});

test("days hidden by the admin are not charged", () => {
  // hidden on the 24th (that day still counts) and shown again on the 27th (that day counts): 25, 26 are free
  const l = L("2026-12-22", "2026-12-30", { hides: [{ from: "2026-12-25", to: "2026-12-26" }] });
  assert.equal(chargeDays(l, "2026-12-01", "2026-12-31"), 7);
  // hidden and shown the same day: nothing is lost
  assert.equal(chargeDays(L("2026-12-22", "2026-12-30", { hides: [{ from: "2026-12-25", to: "2026-12-24" }] }), "2026-12-01", "2026-12-31"), 9);
  // still hidden: free until the end
  assert.equal(chargeDays(L("2026-12-22", "2026-12-30", { hides: [{ from: "2026-12-25", to: null }] }), "2026-12-01", "2026-12-31"), 3);
  // hidden across a month end counts only the part inside each month
  const x = L("2026-12-20", "2027-01-10", { hides: [{ from: "2026-12-30", to: "2027-01-02" }] });
  assert.equal(chargeDays(x, "2026-12-01", "2026-12-31"), 10); // 20..29
  assert.equal(chargeDays(x, "2027-01-01", "2027-01-31"), 8); // 3..10
  // two hidden spells
  const y = L("2026-12-01", "2026-12-10", { hides: [{ from: "2026-12-03", to: "2026-12-04" }, { from: "2026-12-08", to: null }] });
  assert.equal(chargeDays(y, "2026-12-01", "2026-12-31"), 10 - 2 - 3);
});

test("a month's bill per shop: products, product-days and the amount", () => {
  const rows = [
    L("2026-12-01", "2026-12-07"), // 7 days × ₹5
    L("2026-12-10", "2026-12-12", { price: 3 }), // 3 days × ₹3
    { ...L("2026-12-05", "2026-12-06"), shopId: "b" }, // another shop, 2 × ₹5
    L("2026-11-01", "2026-11-30"), // last month: not in December
  ];
  const s = summarize(rows, "2026-12-01", "2026-12-31");
  assert.deepEqual(s.get("a"), { products: 2, days: 10, paise: 7 * 500 + 3 * 300, parts: [{ price: 5, days: 7 }, { price: 3, days: 3 }] });
  assert.equal(s.get("b").paise, 1000);
  assert.equal(s.size, 2);
  assert.equal(describe(s.get("b")), "1 product · 2 product-days × ₹5 = ₹10");
  assert.equal(describe(s.get("a")), "2 products · 10 product-days: 7 × ₹5 + 3 × ₹3 = ₹44");
});

test("the example from the plan: 12 products × 7 days × ₹5 = ₹420", () => {
  const rows = Array.from({ length: 12 }, () => L("2026-12-01", "2026-12-07"));
  const s = summarize(rows, "2026-12-01", "2026-12-31").get("a");
  assert.equal(s.days, 84);
  assert.equal(s.paise, 42000);
  assert.equal(describe(s), "12 products · 84 product-days × ₹5 = ₹420");
});

test("a free shop shows days but no amount; prices with paise are exact", () => {
  const free = summarize([L("2026-12-01", "2026-12-03", { price: 0 })], "2026-12-01", "2026-12-31").get("a");
  assert.equal(free.days, 3);
  assert.equal(free.paise, 0);
  const odd = summarize([L("2026-12-01", "2026-12-03", { price: 0.1 }), L("2026-12-01", "2026-12-03", { price: 0.2 })], "2026-12-01", "2026-12-31").get("a");
  assert.equal(odd.paise, 90); // 3×10 + 3×20 paise, no floating-point crumbs
  assert.equal(fmtRs(90), "₹0.90");
  assert.equal(fmtRs(42000), "₹420");
  assert.equal(fmtRs(123450), "₹1,234.50");
});

test("spreadsheet cells can't run as formulas", () => {
  assert.equal(csvCell("=HYPERLINK(\"x\")"), "\"'=HYPERLINK(\"\"x\"\")\"");
  assert.equal(csvCell("+1"), "'+1");
  assert.equal(csvCell("-1"), "'-1");
  assert.equal(csvCell("@a"), "'@a");
  assert.equal(csvCell("Tea, hot"), "\"Tea, hot\"");
  assert.equal(csvCell(5), "5");
  assert.equal(csvCell(null), "");
});

import { addMonthToKey, cleanDealsFee, cleanDueDay, dueState } from "../lib/dealsBillingCore.js";

test("flat monthly fee: cleaning, due dates and months", () => {
  assert.equal(cleanDealsFee("3000"), 3000);
  assert.equal(cleanDealsFee("₹ 3,000"), 3000);
  assert.equal(cleanDealsFee(""), null);
  assert.equal(cleanDealsFee(0), undefined);
  assert.equal(cleanDealsFee(-5), undefined);
  assert.equal(cleanDealsFee(2_000_000), undefined);
  assert.equal(cleanDealsFee("abc"), undefined);
  assert.equal(cleanDealsFee({}), undefined);
  assert.equal(cleanDueDay("2027-01-05"), "2027-01-05");
  assert.equal(cleanDueDay("2027-02-30"), undefined);
  assert.equal(cleanDueDay("5 Jan"), undefined);
  assert.equal(cleanDueDay(""), null);
  assert.equal(addMonthToKey("2026-12-23"), "2027-01-23");
  assert.equal(addMonthToKey("2027-01-31"), "2027-02-28");
  assert.equal(addMonthToKey("2028-01-31"), "2028-02-29");
  assert.equal(addMonthToKey("2026-03-15", 2), "2026-05-15");
});

test("a due date is ok, soon, today or late", () => {
  assert.deepEqual(dueState("2026-12-30", "2026-12-23"), { days: 7, state: "ok" });
  assert.deepEqual(dueState("2026-12-26", "2026-12-23"), { days: 3, state: "soon" });
  assert.deepEqual(dueState("2026-12-23", "2026-12-23"), { days: 0, state: "today" });
  assert.deepEqual(dueState("2026-12-20", "2026-12-23"), { days: -3, state: "late" });
  assert.equal(dueState(null, "2026-12-23"), null);
});

test("a shop on a flat fee pays nothing per product", () => {
  assert.equal(rulesFor({ dealsFee: 3000, dealsPrice: 5 }, { price: 2 }).price, 0);
  assert.equal(rulesFor({ dealsPrice: 5 }, { price: 2 }).price, 5);
});

import { overdueCsv, overdueRows, overdueWorkbook, totalFee } from "../lib/dealsOverdueCore.js";

test("overdue list: only late fixed-price shops, most late first, with a total", () => {
  const shops = [
    { _id: "a", name: "Late 3", slug: "a", dealsFee: 3000, dealsDue: "2026-12-20", contactPhone: "99" },
    { _id: "b", name: "Late 10", slug: "b", dealsFee: 1500.5, dealsDue: "2026-12-13" },
    { _id: "c", name: "Today", slug: "c", dealsFee: 100, dealsDue: "2026-12-23" },
    { _id: "d", name: "Future", slug: "d", dealsFee: 100, dealsDue: "2026-12-30" },
    { _id: "e", name: "No fee", slug: "e", dealsDue: "2026-12-01" },
    { _id: "f", name: "No date", slug: "f", dealsFee: 100 },
  ];
  const rows = overdueRows(shops, "2026-12-23");
  assert.deepEqual(rows.map((r) => [r.name, r.daysLate]), [["Late 10", 10], ["Late 3", 3]]);
  assert.equal(totalFee(rows), 4500.5);
  const csv = overdueCsv([{ ...rows[0], name: "=SUM(A1)" }, rows[1]]);
  assert.ok(csv.includes("'=SUM(A1)"), "formula text is neutralised");
  assert.ok(csv.includes("Total,,,,4500.50"));
  const x = overdueWorkbook(rows);
  assert.equal(x.subarray(0, 2).toString(), "PK");
});

test("a product with two records (put back, or a new price) is counted as one product, with all its days", async () => {
  const { summarize } = await import("../lib/dealsBillingCore.js");
  const s = summarize(
    [
      { _id: "d1", shopId: "s", price: 5, from: "2026-03-01", to: "2026-03-02" },
      { _id: "r2", dealId: "d1", shopId: "s", price: 6, from: "2026-03-05", to: "2026-03-06" },
      { _id: "d2", shopId: "s", price: 5, from: "2026-03-01", to: "2026-03-01" },
    ],
    "2026-03-01",
    "2026-03-31"
  ).get("s");
  assert.equal(s.products, 2);
  assert.equal(s.days, 5);
  assert.equal(s.paise, (2 * 5 + 2 * 6 + 1 * 5) * 100);
});
