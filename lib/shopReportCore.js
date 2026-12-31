// The "closing report" the admin downloads before deleting a shop: what the shop did with the app, in plain words and numbers.
// Pure (no database), so tests can use it. Takes plain data (see lib/shopReport.js) and returns sheets for lib/xlsx.js.
import { excelDay } from "./xlsx.js";

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null); // one decimal, or empty when there is nothing to divide by
const avg = (stars, n) => (n > 0 ? Math.round((stars / n) * 100) / 100 : null);
const rs = (n) => (Number.isFinite(n) ? `₹${Number(n).toLocaleString("en-IN")}` : "");
const dateTime = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const monthName = (m) => new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`));
const fmtDay = (v) => (v ? dayFmt.format(new Date(v)) : "");
const T = (header, width = 16) => ({ header, width, type: "text" });
const N = (header, width = 12) => ({ header, width, type: "number" });
const D = (header, width = 14) => ({ header, width, type: "date" });
const R = (header, width = 13) => ({ header, width, type: "rupees" });

/** What the months say: best and weakest month, the busiest, and whether the last 3 months are up or down on the 3 before. */
export function monthInsights(months) {
  const rows = months.map((m) => ({ month: m.month, ratings: (m.happy || 0) + (m.unhappy || 0), happy: m.happy || 0, stars: m.stars || 0 })).filter((m) => m.ratings > 0);
  if (!rows.length) return { best: null, weakest: null, busiest: null, recent: null, before: null, change: null };
  const byAvg = [...rows].sort((a, b) => b.stars / b.ratings - a.stars / a.ratings || b.ratings - a.ratings);
  // A month with only 1 or 2 ratings says little, so best/weakest are chosen among months with at least 5 (or all, if none has).
  const solid = byAvg.filter((m) => m.ratings >= 5);
  const pool = solid.length >= 2 ? solid : byAvg;
  const busiest = [...rows].sort((a, b) => b.ratings - a.ratings)[0];
  const all = [...months].sort((a, b) => a.month.localeCompare(b.month));
  const sum = (list) => list.reduce((t, m) => t + (m.happy || 0) + (m.unhappy || 0), 0);
  const recent = all.slice(-3);
  const before = all.slice(-6, -3);
  const r = sum(recent);
  const b = sum(before);
  return { best: pool[0], weakest: pool[pool.length - 1], busiest, recent: r, before: before.length ? b : null, change: before.length && b > 0 ? Math.round(((r - b) / b) * 100) : null };
}

/** One sentence per fact, in plain words, for the top of the Summary sheet. */
export function plainWords(d) {
  const t = d.totals;
  const lines = [];
  const happy = (t.stars?.[4] || 0) + (t.stars?.[5] || 0);
  const starSum = [1, 2, 3, 4, 5].reduce((a, s) => a + s * (t.stars?.[s] || 0), 0);
  if (t.ratings > 0) lines.push(`Customers gave ${t.ratings} rating${t.ratings === 1 ? "" : "s"}, ${avg(starSum, t.ratings)} stars on average; ${pct(happy, t.ratings)}% were happy (4–5 stars).`);
  else lines.push("No customer ratings were recorded.");
  if (t.ratings > 0 && t.google > 0) lines.push(`${t.google} customer${t.google === 1 ? "" : "s"} went on to Google after rating (${pct(t.google, t.ratings)}% of ratings).`);
  const mi = monthInsights(d.months);
  if (mi.best && mi.weakest && mi.best.month !== mi.weakest.month) lines.push(`Best month: ${monthName(mi.best.month)} (${avg(mi.best.stars, mi.best.ratings)} stars from ${mi.best.ratings}). Weakest month: ${monthName(mi.weakest.month)} (${avg(mi.weakest.stars, mi.weakest.ratings)} stars from ${mi.weakest.ratings}).`);
  if (mi.change != null) lines.push(`Ratings in the last 3 months were ${mi.recent}, ${mi.change >= 0 ? "up" : "down"} ${Math.abs(mi.change)}% on the 3 months before (${mi.before}).`);
  if (d.feedbackCount > 0) lines.push(`${d.feedbackCount} customer${d.feedbackCount === 1 ? "" : "s"} left private feedback (1–3 star ratings only).`);
  if (d.offers?.length) {
    const sent = d.offers.reduce((a, o) => a + (o.sentTo || 0), 0);
    const red = d.offers.reduce((a, o) => a + (o.redeemed || 0), 0);
    lines.push(`${d.offers.length} offer${d.offers.length === 1 ? "" : "s"} sent (${sent} notifications delivered, ${red} used at the counter).`);
  }
  if (d.products?.length) {
    const likes = d.products.reduce((a, p) => a + (p.likes || 0) - (p.unlikes || 0), 0);
    const shares = d.products.reduce((a, p) => a + (p.shares || 0), 0);
    lines.push(`${d.products.length} product${d.products.length === 1 ? "" : "s"} listed in Nearby Deals, with ${Math.max(0, likes)} likes and ${shares} shares.`);
  }
  return lines;
}

function summarySheet(d, now, by) {
  const s = d.shop;
  const t = d.totals;
  const happy = (t.stars?.[4] || 0) + (t.stars?.[5] || 0);
  const unhappy = (t.stars?.[1] || 0) + (t.stars?.[2] || 0) + (t.stars?.[3] || 0);
  const starSum = [1, 2, 3, 4, 5].reduce((a, k) => a + k * (t.stars?.[k] || 0), 0);
  const mi = monthInsights(d.months);
  const planEnd = s.status === "trial" ? s.trialEndsAt : s.paidUntil;
  const rows = [];
  const sec = (title) => rows.push([title.toUpperCase(), ""]);
  const row = (k, v) => rows.push([k, v == null ? "" : String(v)]);
  sec("The shop");
  row("Shop name", s.name);
  row("Rating page link", d.site ? `${d.site}/r/${s.slug}` : `/r/${s.slug}`);
  row("Status when closed", s.status);
  row("Joined on", fmtDay(s.createdAt));
  row("Plan / trial ended on", fmtDay(planEnd));
  row("Owner", s.owner ? `${s.owner.name || ""} <${s.owner.email}>`.trim() : "No owner login");
  row("Contact person", [s.contact?.name, s.contact?.phone, s.contact?.phone2].filter(Boolean).join(" · "));
  row("Notes", s.contact?.notes);
  sec("In plain words");
  for (const line of plainWords(d)) row("•", line);
  sec("Ratings, all time");
  row("Scans of the QR code", t.scans);
  row("Ratings", t.ratings);
  row("Average stars", avg(starSum, t.ratings));
  row("Happy ratings (4–5 stars)", `${happy} (${pct(happy, t.ratings) ?? 0}%)`);
  row("Unhappy ratings (1–3 stars)", `${unhappy} (${pct(unhappy, t.ratings) ?? 0}%)`);
  row("Went to Google after rating", `${t.google} (${pct(t.google, t.ratings) ?? 0}% of ratings)`);
  row("Tapped “Review on Google” first", t.direct || 0);
  row("Scans that became a rating", `${pct(t.ratings, t.scans) ?? 0}%`);
  row("Months with ratings", d.months.filter((m) => (m.happy || 0) + (m.unhappy || 0) > 0).length);
  if (mi.busiest) row("Busiest month", `${monthName(mi.busiest.month)} (${mi.busiest.ratings} ratings)`);
  row("Private feedback messages", d.feedback ? d.feedbackCount : `${d.feedbackCount} (the Feedback sheet is left out: this account may not download customer details)`);
  sec("Offers");
  row("Followers when closed", d.followers);
  row("Offers sent", d.offers?.length || 0);
  sec("Nearby Deals");
  row("Products listed (in the data we hold)", d.products?.length || 0);
  row("Customers who opened the shop page", d.dealMonths?.reduce((a, m) => a + m.open, 0) || 0);
  sec("About this report");
  row("Made on", dateTime.format(now));
  if (by) row("Made by", by);
  row("Keep it private", "This file holds customer details. Share it only with the shop owner and delete your copy when you no longer need it.");
  return { sheetName: "Summary", columns: [T("Item", 36), T("Value", 90)], rows, freezeCols: 0 };
}

function monthsSheet(d) {
  const rows = d.months.map((m, i, all) => {
    const n = (m.happy || 0) + (m.unhappy || 0);
    const prev = i > 0 ? (all[i - 1].happy || 0) + (all[i - 1].unhappy || 0) : null;
    return [monthName(m.month), m.scans || 0, n, m.happy || 0, m.unhappy || 0, avg(m.stars, n), pct(m.happy || 0, n), m.google || 0, pct(m.google || 0, n), m.direct || 0, prev > 0 ? Math.round(((n - prev) / prev) * 100) : null];
  });
  const t = d.totals;
  const happy = (t.stars?.[4] || 0) + (t.stars?.[5] || 0);
  const starSum = [1, 2, 3, 4, 5].reduce((a, k) => a + k * (t.stars?.[k] || 0), 0);
  rows.push(["ALL TIME", t.scans, t.ratings, happy, t.ratings - happy, avg(starSum, t.ratings), pct(happy, t.ratings), t.google, pct(t.google, t.ratings), t.direct || 0, null]);
  return {
    sheetName: "Ratings by month",
    columns: [T("Month", 14), N("Scans"), N("Ratings"), N("Happy (4–5 stars)"), N("Unhappy (1–3 stars)"), N("Average stars"), N("Happy %"), N("Went to Google after rating", 16), N("% of ratings who went to Google", 16), N("Tapped Review on Google first", 16), N("Ratings vs last month %", 14)],
    rows,
    freezeCols: 1,
  };
}

function starsSheet(d) {
  const t = d.totals;
  const rows = [5, 4, 3, 2, 1].map((s) => [`${s} star${s === 1 ? "" : "s"}`, t.stars?.[s] || 0, pct(t.stars?.[s] || 0, t.ratings)]);
  rows.push(["Total", t.ratings, t.ratings > 0 ? 100 : null]);
  return { sheetName: "Star split", columns: [T("Stars", 14), N("Ratings"), N("Share %")], rows, freezeCols: 0 };
}

function feedbackSheet(d) {
  return {
    sheetName: "Feedback",
    columns: [T("Date", 22), N("Stars", 8), T("Name", 22), T("Phone", 16), T("Message", 90), T("Read", 8)],
    rows: d.feedback.map((f) => [dateTime.format(new Date(f.createdAt)), f.stars ?? "", f.name || "", f.phone || "", f.message, f.isRead ? "Yes" : "No"]),
    freezeCols: 0,
  };
}

function offersSheet(d) {
  return {
    sheetName: "Offers",
    columns: [D("Sent on"), T("Offer", 50), D("Valid till"), N("Followers when sent"), N("Delivered"), N("Failed"), N("Stopped following"), N("Used at counter"), N("Used % of delivered"), N("Spin & Win spins"), N("Prizes used")],
    rows: (d.offers || []).map((o) => [excelDay(o.sentAt), o.text, excelDay(o.endsAt), o.followers || 0, o.sentTo || 0, o.failed || 0, o.removed || 0, o.redeemed || 0, pct(o.redeemed || 0, o.sentTo || 0), o.spins || 0, o.prizesUsed || 0]),
    freezeCols: 2,
  };
}

function productsSheet(d) {
  return {
    sheetName: "Deals products",
    columns: [T("Product", 36), T("Now", 10), R("Old price"), R("New price"), N("% off", 8), D("First day"), D("Last day"), N("Days listed", 10), N("Likes", 8), N("Taken back", 10), N("Shares", 8), N("Net likes + shares", 12), N("Per day listed", 12), N("Opened by customers", 12)],
    rows: (d.products || []).map((p) => {
      const net = Math.max(0, (p.likes || 0) - (p.unlikes || 0) + (p.shares || 0));
      return [p.name, p.state, p.oldPrice, p.newPrice, p.percent, excelDay(p.from), excelDay(p.to), p.days ?? null, p.likes || 0, p.unlikes || 0, p.shares || 0, net, p.days > 0 ? Math.round((net / p.days) * 10) / 10 : null, p.clicks ?? null];
    }),
    freezeCols: 1,
  };
}

function dealMonthsSheet(d) {
  return {
    sheetName: "Deals by month",
    columns: [T("Month", 14), N("Opened the shop page"), N("Asked for directions"), N("Called"), N("Product-days listed"), R("Billed for products")],
    rows: (d.dealMonths || []).map((m) => [monthName(m.month), m.open, m.directions, m.call, m.productDays, m.paise != null ? m.paise / 100 : null]),
    freezeCols: 1,
  };
}

const BOOST_KIND = { featured: "Featured shop", banner: "Banner" };
const BOOST_STATE = { requested: "Asked, never started", approved: "Approved, not paid", rejected: "Rejected", cancelled: "Cancelled" };
const midday = (key) => excelDay(new Date(`${key}T12:00:00+05:30`));

/** What the shop paid for boosts and banners, and what goes back to it. */
export function boostMoney(boosts = []) {
  const paid = boosts.filter((b) => b.status === "paid" || (b.status === "cancelled" && b.refund != null));
  return { count: paid.length, paid: paid.reduce((t, b) => t + b.price, 0), given: paid.filter((b) => !b.open).reduce((t, b) => t + (b.refund || 0), 0), due: paid.filter((b) => b.open).reduce((t, b) => t + (b.refund || 0), 0), missed: paid.filter((b) => b.status === "paid" && !b.open).reduce((t, b) => t + (b.lostAmount || 0), 0) };
}

function boostsSheet(d) {
  return {
    sheetName: "Boosts and banners",
    columns: [T("Kind", 16), T("Where", 24), D("First day"), D("Last day"), N("Days", 8), R("Price"), T("State", 24), D("Paid on"), T("Payment reference", 20), N("Days used", 10), N("Days not shown", 10), R("Worth of days not shown", 14), R("Money back"), N("Seen", 10), N("Tapped", 10)],
    rows: d.boosts.map((b) => [BOOST_KIND[b.type] || b.type, b.area, midday(b.startsOn), midday(b.endsOn), b.days, b.price, b.status === "paid" ? (b.open ? "Paid, not over yet" : "Paid, finished") : b.status === "cancelled" && b.refund != null ? "Paid, taken off early" : BOOST_STATE[b.status] || b.status, b.paidAt ? excelDay(b.paidAt) : null, b.payRef, b.used, b.lost || null, b.lostAmount || null, b.refund, b.views, b.clicks]),
    freezeCols: 1,
  };
}

function moneySheet(d) {
  const s = d.shop;
  const rows = [];
  const row = (k, v, note = "") => rows.push([k, v == null ? "" : String(v), note]);
  row("Plan", s.plan, "");
  row("Base price per month", rs(s.monthlyPrice), "Before any token-holder discount");
  if (s.discountPct) row("Token-holder discount", `${s.discountPct}%`, "On the base plan only");
  for (const a of s.addonLabels || []) row("Add-on", a, "");
  if (s.offersEnabled) row("Offers add-on price per month", rs(s.offersPrice), "");
  row("Total per month when closed", rs(s.totalPrice), "");
  row("Trial ends / paid until", `${fmtDay(s.trialEndsAt)} / ${fmtDay(s.paidUntil)}`, "");
  if (d.deals?.fee) row("Nearby Deals fixed fee per month", rs(d.deals.fee), `Next payment due: ${d.deals.due || "not set"}`);
  else if (d.deals?.price > 0) row("Nearby Deals price per product per day", rs(d.deals.price), "");
  if (d.deals) row("Nearby Deals billed to date (per-product days)", d.deals.billed > 0 ? rs(d.deals.billed / 100) : "₹0", "Sum of the months on the Deals by month sheet");
  if (d.boosts?.length) {
    const m = boostMoney(d.boosts);
    row("Boosts and banners paid for", `${rs(m.paid)} (${m.count})`, "See the Boosts and banners sheet");
    if (m.given > 0) row("Money back for boosts taken off early", rs(m.given), "As worked out when they were taken off");
    if (m.missed > 0) row("Finished boosts: worth of the days not shown", rs(m.missed), "The shop was off or the banner was paused. Give it back if you agree.");
    if (m.due > 0) row("Money back if the shop closes today", rs(m.due), "For paid boosts that are not over. Send it to the shop yourself.");
  }
  row("Payment records", "Not stored", "This system keeps the plan dates, not payment receipts. Check your own bank or UPI records for what was actually received.");
  return { sheetName: "Money and plan", columns: [T("Item", 42), T("Value", 40), T("Note", 70)], rows, freezeCols: 0 };
}

/**
 * data: { shop (admin shop object), site, totals, months, feedback (null if the person may not see it), feedbackCount,
 *         followers, offers, products, dealMonths, deals, boosts }.
 * Returns the sheets, in reading order.
 */
export function reportSheets(data, { now = new Date(), by = "" } = {}) {
  const sheets = [summarySheet(data, now, by), monthsSheet(data), starsSheet(data)];
  if (data.feedback) sheets.push(feedbackSheet(data));
  sheets.push(offersSheet(data));
  if (data.products?.length || data.dealMonths?.length) sheets.push(productsSheet(data), dealMonthsSheet(data));
  if (data.boosts?.length) sheets.push(boostsSheet(data));
  sheets.push(moneySheet(data));
  return sheets;
}

/** All sheets in ONE csv file, one block after the other with the sheet's name above it. Text that starts like a formula is neutralised. */
export function reportCsv(sheets) {
  const cell = (v, type) => {
    let s = v == null ? "" : String(v);
    if (type === "date" && v !== "" && v != null && Number.isFinite(Number(v))) s = dayFmt.format(new Date((Number(v) - 25569) * 86_400_000 + 12 * 3_600_000));
    if (/^[=+\-@\t\r]/.test(s) && !/^\+[\d ]+$/.test(s) && !(type === "number" && Number.isFinite(Number(s)))) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const out = [];
  for (const sh of sheets) {
    out.push(cell(`== ${sh.sheetName} ==`));
    out.push(sh.columns.map((c) => cell(c.header)).join(","));
    for (const r of sh.rows) out.push(sh.columns.map((c, i) => cell(r[i], c.type)).join(","));
    out.push("");
  }
  return "﻿" + out.join("\r\n") + "\r\n";
}
