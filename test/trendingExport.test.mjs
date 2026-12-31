import test from "node:test";
import assert from "node:assert/strict";
import { csvCell, csvFile, fileSlug } from "../lib/csvCore.js";
import { goingRows, productRows, rankedRows, statusOf } from "../lib/trendingExportCore.js";

const keys = ["2026-01-01", "2026-01-02", "2026-01-03"];

test("cells: numbers stay numbers, formulas are neutralised, quotes escaped", () => {
  assert.equal(csvCell(-5), "-5");
  assert.equal(csvCell(NaN), "");
  assert.equal(csvCell("=SUM(A1)"), "'=SUM(A1)");
  assert.equal(csvCell("@cmd"), "'@cmd");
  assert.equal(csvCell("+91 98765 43210"), "+91 98765 43210");
  assert.equal(csvCell('say "hi", ok'), '"say ""hi"", ok"');
  assert.equal(csvCell(null), "");
  assert.equal(csvCell("दूध 1 लीटर"), "दूध 1 लीटर");
});

test("file starts with the byte-order mark and uses Windows line ends", () => {
  const f = csvFile([["a", 1], ["b", 2]]);
  assert.ok(f.startsWith("\uFEFF"));
  assert.equal(f, "\uFEFFa,1\r\nb,2\r\n");
});

test("file names are safe", () => {
  assert.equal(fileSlug("Shree Ram Dairy!"), "shree-ram-dairy");
  assert.equal(fileSlug("../../etc/passwd"), "etc-passwd");
  assert.equal(fileSlug("दूध"), "file");
  assert.equal(fileSlug("", "x"), "x");
});

test("status words", () => {
  assert.equal(statusOf({}), "Live");
  assert.equal(statusOf({ ended: true }), "Ended");
  assert.equal(statusOf({ removed: true, ended: true }), "Removed by owner");
  assert.equal(statusOf({ hidden: true, removed: true }), "Hidden by admin");
});

test("one product: every day is listed and the totals add up", () => {
  const by = new Map([["2026-01-01", { likes: 2, unlikes: 0, shares: 1, directions: 2 }], ["2026-01-03", { likes: 1, unlikes: 1, shares: 0 }]]);
  const rows = productRows({ name: "Milk", shopName: "S", status: "Live", from: "2026-01-01", to: "2026-01-09", newPrice: 40, oldPrice: 50, percent: 20 }, keys, by, { by: "Admin", at: "now" });
  const t = rows.findIndex((r) => r[0] === "Date");
  assert.deepEqual(rows[t + 1], ["2026-01-01", 2, 0, 1, 2, 9, 9]);
  assert.deepEqual(rows[t + 2], ["2026-01-02", 0, 0, 0, 0, 0, 9]); // a quiet day still has its row
  assert.deepEqual(rows[t + 3], ["2026-01-03", 1, 1, 0, 0, 0, 9]);
  assert.deepEqual(rows[t + 4], ["Total", 3, 1, 1, 2, 9, ""]);
  assert.equal(rows[0][1], "Milk");
  assert.ok(rows.some((r) => r[0] === "Downloaded" && /Admin/.test(r[1])));
});

test("ranked list: ranks, groups, unranked rows", () => {
  const p = (id, name, perDay) => ({ id, name, shopName: "S", area: "A", liveDays: 3, likes: 3, unlikes: 0, shares: 0, directions: 0, net: 3, perDay, oldPrice: 10, newPrice: 8, percent: 20, from: "2026-01-01", to: "2026-01-03" });
  const rows = rankedRows({ ranked: [p("1", "A", 1), p("2", "=B", 0.333333)], unranked: [p("3", "New", 0)], groupOf: (id) => (id === "1" ? "Most trending" : "Medium"), keys, minLive: 3, removed: true });
  const h = rows.findIndex((r) => r[0] === "Rank");
  assert.deepEqual(rows[h + 1].slice(0, 3), [1, "Most trending", "A"]);
  assert.equal(rows[h + 2][14], 0.33);
  assert.deepEqual(rows[h + 3].slice(0, 2), ["", "Not ranked yet"]);
  assert.equal(csvCell(rows[h + 2][2]), "'=B"); // a product named like a formula is safe in the file
});

test("going: daily table, totals, per-shop table", () => {
  const rows = goingRows({ keys, series: { open: [5, 0, 5], directions: [2, 0, 1], call: [1, 0, 0], arrived: [0, 0, 1] }, shops: [{ name: "S", area: "A", open: 10, directions: 3, call: 1, arrived: 1 }, { name: "Z", open: 0, directions: 0, call: 0 }] });
  const t = rows.findIndex((r) => r[0] === "Date");
  assert.deepEqual(rows[t + 1], ["2026-01-01", 5, 2, 1, 0]);
  assert.deepEqual(rows[t + 4], ["Total", 10, 3, 1, 1]);
  const s = rows.findIndex((r) => r[0] === "Shop");
  assert.deepEqual(rows[s + 1], ["S", "A", 10, 3, 1, 1, 40]);
  assert.equal(rows[s + 2][6], ""); // nobody opened it: no rate
  const now = goingRows({ keys, series: { open: [5, 0, 5], directions: [2, 0, 1], call: [1, 0, 0], arrived: [0, 0, 0] }, shops: [{ name: "S", area: "A", open: 10, directions: 3, call: 1, arrived: 0 }] });
  assert.ok(!now.flat().includes("Arrived")); // no arrivals in the period: no empty column
  assert.deepEqual(now.at(-1), ["S", "A", 10, 3, 1, 40]);
});
