import test from "node:test";
import assert from "node:assert/strict";
import { boostMoney, monthInsights, plainWords, reportCsv, reportSheets } from "../lib/shopReportCore.js";
import { buildWorkbook } from "../lib/xlsx.js";

const data = (over = {}) => ({
  site: "https://x.test",
  shop: { name: "Sharma Sweets", slug: "sharma", status: "active", plan: "basic", monthlyPrice: 499, totalPrice: 598, addonLabels: ["Shop page"], offersEnabled: true, offersPrice: 199, createdAt: "2026-01-05T00:00:00Z", paidUntil: "2026-09-01T00:00:00Z", trialEndsAt: null, contact: { name: "Raj", phone: "98765 43210", notes: "=cmd" }, owner: { name: "Raj", email: "raj@x.test" } },
  totals: { ratings: 40, stars: { 1: 2, 2: 1, 3: 3, 4: 14, 5: 20 }, google: 12, scans: 100, direct: 3 },
  months: [
    { month: "2026-03", happy: 5, unhappy: 1, stars: 26, google: 2, scans: 20 },
    { month: "2026-04", happy: 10, unhappy: 2, stars: 52, google: 4, scans: 30 },
    { month: "2026-05", happy: 19, unhappy: 3, stars: 100, google: 6, scans: 50 },
  ],
  feedback: [{ createdAt: "2026-04-02T10:00:00Z", stars: 2, name: "A", phone: "+91 98765 43210", message: "=HYPERLINK(\"x\")", isRead: true }],
  feedbackCount: 1,
  followers: 30,
  offers: [{ sentAt: "2026-04-10T00:00:00Z", text: "10% off", sentTo: 25, followers: 30, redeemed: 5, spins: 4, prizesUsed: 2 }],
  products: [{ name: "Jalebi", state: "Removed", likes: 10, unlikes: 2, shares: 4, days: 4, from: "2026-04-01", to: "2026-04-04", clicks: null }],
  dealMonths: [{ month: "2026-04", open: 20, directions: 5, call: 2, productDays: 4, paise: 800 }],
  deals: { fee: 0, price: 2, due: "", billed: 800 },
  ...over,
});

test("monthInsights: best, weakest and the 3-month change", () => {
  const mi = monthInsights(data().months);
  assert.equal(mi.busiest.month, "2026-05");
  assert.equal(mi.recent, 40);
  assert.equal(mi.change, null); // nothing before the last 3 months
  const more = [{ month: "2026-01", happy: 2, unhappy: 0, stars: 10 }, { month: "2026-02", happy: 2, unhappy: 0, stars: 10 }, { month: "2026-03", happy: 2, unhappy: 0, stars: 10 }, ...data().months.map((m) => ({ ...m, month: m.month.replace("2026-0", "2026-0") }))];
  assert.equal(monthInsights(more.slice(0, 3).concat(data().months.map((m, i) => ({ ...m, month: `2026-0${4 + i}` })))).change, 567); // 40 vs 6
  assert.deepEqual(monthInsights([]), { best: null, weakest: null, busiest: null, recent: null, before: null, change: null });
});

test("plainWords: says the main facts in sentences", () => {
  const lines = plainWords(data()).join(" ");
  assert.match(lines, /40 ratings, 4\.\d+ stars/);
  assert.match(lines, /85% were happy/);
  assert.match(lines, /30% of ratings/);
  assert.match(lines, /1 offer sent/);
  assert.match(lines, /1 product listed/);
  assert.match(plainWords(data({ totals: { ratings: 0, stars: {}, google: 0, scans: 0 }, months: [], offers: [], products: [], feedbackCount: 0 })).join(" "), /No customer ratings/);
});

test("reportSheets: all sheets in reading order; feedback only when allowed", () => {
  const names = reportSheets(data()).map((s) => s.sheetName);
  assert.deepEqual(names, ["Summary", "Ratings by month", "Star split", "Feedback", "Offers", "Deals products", "Deals by month", "Money and plan"]);
  const noFb = reportSheets(data({ feedback: null })).map((s) => s.sheetName);
  assert.ok(!noFb.includes("Feedback"));
  assert.ok(!reportSheets(data({ products: [], dealMonths: [] })).map((s) => s.sheetName).includes("Deals products"));
});

test("Ratings by month: percentages, the change on last month and an all-time row", () => {
  const sh = reportSheets(data()).find((s) => s.sheetName === "Ratings by month");
  assert.equal(sh.rows.length, 4);
  assert.equal(sh.rows[1][2], 12); // April ratings
  assert.equal(sh.rows[1][6], 83.3); // happy %
  assert.equal(sh.rows[1][10], 100); // 6 → 12
  assert.equal(sh.rows[3][0], "ALL TIME");
  assert.equal(sh.rows[3][2], 40);
});

test("Star split adds up to the total", () => {
  const sh = reportSheets(data()).find((s) => s.sheetName === "Star split");
  assert.deepEqual(sh.rows.map((r) => r[1]), [20, 14, 3, 1, 2, 40]);
});

test("workbook builds with every sheet, and a formula-looking text stays text", () => {
  const buf = buildWorkbook(reportSheets(data()));
  assert.equal(buf.subarray(0, 2).toString(), "PK");
  const csv = reportCsv(reportSheets(data()));
  assert.ok(csv.includes("== Summary =="));
  assert.ok(csv.includes("'=HYPERLINK"), "a message starting with = is neutralised");
  assert.ok(csv.includes("+91 98765 43210"), "a plain phone number is kept as it is");
  assert.ok(csv.includes("'=cmd"));
  assert.ok(csv.includes("== Money and plan =="));
});

test("a fixed-fee shop and a shop without Deals", () => {
  const money = reportSheets(data({ deals: { fee: 1500, due: "2026-06-01", price: 0, billed: 0 } })).find((s) => s.sheetName === "Money and plan");
  assert.ok(money.rows.some((r) => /fixed fee/.test(r[0]) && /1,500/.test(r[1])));
  const none = reportSheets(data({ products: [], dealMonths: [], deals: null })).find((s) => s.sheetName === "Money and plan");
  assert.ok(!none.rows.some((r) => /Nearby Deals/.test(r[0])));
  assert.ok(none.rows.some((r) => /Payment records/.test(r[0])));
});

test("boosts are in the closing report: what was paid, what was given back, what goes back now", () => {
  const b = (x) => ({ type: "featured", area: "My area", startsOn: "2026-05-01", endsOn: "2026-05-05", days: 5, price: 200, status: "paid", open: false, used: 5, lost: 0, refund: null, views: 1, clicks: 0, ...x });
  const boosts = [b({ lost: 1, lostAmount: 40, used: 4 }), b({ status: "cancelled", used: 2, refund: 120 }), b({ type: "banner", open: true, used: 1, refund: 160 }), b({ status: "rejected", used: null })];
  assert.deepEqual(boostMoney(boosts), { count: 3, paid: 600, given: 120, due: 160, missed: 40 });
  const sheets = reportSheets(data({ boosts }));
  const sheet = sheets.find((s) => s.sheetName === "Boosts and banners");
  assert.equal(sheet.rows.length, 4);
  assert.ok(sheet.rows.every((r) => r.length === sheet.columns.length));
  assert.match(reportCsv(sheets), /Money back if the shop closes today/);
  assert.ok(!reportSheets(data()).some((s) => s.sheetName === "Boosts and banners"));
  assert.ok(buildWorkbook(sheets).length > 1000);
});
