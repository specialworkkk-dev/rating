// Nearby Deals: how long a product may stay listed, and what it costs (rupees per product per day).
// Pure (no database), so tests and the browser can use it. Days are India calendar days written "YYYY-MM-DD".
import { DEAL_MAX_DAYS } from "./dealsCore.js";

export const PRICE_MAX = 1000; // rupees per product per day

const DAY_MS = 86_400_000;
const KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const dayNo = (key) => Math.round(Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) / DAY_MS);

/** The day key n days after (or before) a day key. */
export const addDays = (key, n) => new Date((dayNo(key) + n) * DAY_MS).toISOString().slice(0, 10);

/** Whole days from a to b (b − a). */
export const dayDiff = (a, b) => dayNo(b) - dayNo(a);

export const isMonthKey = (m) => typeof m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

/** First and last day key of a "YYYY-MM" month. */
export function monthRange(m) {
  const start = `${m}-01`;
  const next = Number(m.slice(5)) === 12 ? `${Number(m.slice(0, 4)) + 1}-01-01` : `${m.slice(0, 5)}${String(Number(m.slice(5)) + 1).padStart(2, "0")}-01`;
  return { start, end: addDays(next, -1) };
}

export const addMonths = (m, n) => {
  const t = Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
};

/** The admin's days limit: a whole number 1–60. Blank → null (use the shared one). Anything else → undefined (refuse). */
export function cleanDealsDays(v) {
  if (v === "" || v == null) return null;
  if (!(typeof v === "number" || typeof v === "string")) return undefined;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= DEAL_MAX_DAYS ? n : undefined;
}

/** The admin's price in rupees per product per day: 0–1000, at most 2 decimals. Blank → null. Anything else → undefined. */
export function cleanDealsPrice(v) {
  if (v === "" || v == null) return null;
  if (!(typeof v === "number" || typeof v === "string")) return undefined;
  const n = Number(typeof v === "string" ? v.replace(/[₹,\s]/g, "") : v);
  if (!Number.isFinite(n) || n < 0 || n > PRICE_MAX) return undefined;
  return Math.round(n * 100) / 100;
}

/** The rules that apply to a shop: its own value if the admin set one, else the shared one, else the default. A shop on a flat monthly fee pays nothing per product. */
export const rulesFor = (shop, shared) => ({
  maxDays: shop?.dealsMaxDays ?? shared?.maxDays ?? DEAL_MAX_DAYS,
  price: shop?.dealsFee > 0 ? 0 : (shop?.dealsPrice ?? shared?.price ?? 0),
});

export const FEE_MAX = 1_000_000; // rupees per month

/** The admin's flat monthly advertising price in rupees (at most 2 decimals, more than 0). Blank → null (no flat price). Anything else → undefined. */
export function cleanDealsFee(v) {
  if (v === "" || v == null) return null;
  if (!(typeof v === "number" || typeof v === "string")) return undefined;
  const n = Number(typeof v === "string" ? v.replace(/[₹,\s]/g, "") : v);
  if (!Number.isFinite(n) || n < 1 || n > FEE_MAX) return undefined;
  return Math.round(n * 100) / 100;
}

/** A due date "YYYY-MM-DD" that is a real day. Blank → null. Anything else → undefined. */
export function cleanDueDay(v) {
  if (v === "" || v == null) return null;
  if (typeof v !== "string" || !KEY_RE.test(v)) return undefined;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? undefined : v;
}

/** The same day next month (or n months on), kept inside short months: 31 Jan → 28 Feb. */
export function addMonthToKey(key, n = 1) {
  const t = Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1 + n;
  const y = Math.floor(t / 12);
  const m = (t % 12) + 1;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(Math.min(Number(key.slice(8, 10)), last)).padStart(2, "0")}`;
}

/** Where a due date stands today: days left (negative = late) and "ok" | "soon" (3 days or less) | "today" | "late". Null without a date. */
export function dueState(due, today) {
  if (!due || !KEY_RE.test(due)) return null;
  const days = dayDiff(today, due);
  return { days, state: days < 0 ? "late" : days === 0 ? "today" : days <= 3 ? "soon" : "ok" };
}

/** How many days of [lo, hi] fall in at least one of these times [{ from, to }] (`to` null = no end yet). A day in two of them counts once. */
export function daysIn(periods, lo, hi) {
  const inside = (periods || [])
    .map((p) => ({ from: p.from > lo ? p.from : lo, to: p.to == null || p.to > hi ? hi : p.to }))
    .filter((p) => p.to >= p.from)
    .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  let days = 0;
  let done = null; // counted up to and including this day
  for (const p of inside) {
    const from = done && p.from <= done ? addDays(done, 1) : p.from;
    if (p.to < from) continue;
    days += dayDiff(from, p.to) + 1;
    done = p.to;
  }
  return days;
}

/** Days a product is charged inside [start, end]: listed from `from` to `to`, minus the days the admin hid it and the days its shop was off (`off`). */
export function chargeDays(l, start, end, off = []) {
  const lo = l.from > start ? l.from : start;
  const hi = l.to < end ? l.to : end;
  if (!KEY_RE.test(lo) || !KEY_RE.test(hi) || hi < lo) return 0;
  return dayDiff(lo, hi) + 1 - daysIn([...(l.hides || []), ...off], lo, hi);
}

const paiseOf = (price) => Math.round(Number(price) * 100);

/**
 * Adds up listings per shop for the days in [start, end], one at a time (a month can have more of them than fit in memory at once).
 * `add(listing)` for each, then `sums()`: Map(shop id -> { products, days, paise, parts: [{ price, days }] }).
 * `offs`: Map(shop id -> the times that shop was off), not charged.
 */
export function adder(start, end, offs = new Map()) {
  const out = new Map();
  const counted = new Set(); // one product can have more than one record (put back, new price): count it once
  return {
    add(l) {
      const k = String(l.shopId);
      const d = chargeDays(l, start, end, offs.get(k));
      if (d <= 0) return;
      const s = out.get(k) || { products: 0, days: 0, paise: 0, parts: [] };
      const product = l.dealId || l._id;
      if (!product || !counted.has(`${k}:${product}`)) s.products += 1;
      if (product) counted.add(`${k}:${product}`);
      s.days += d;
      s.paise += paiseOf(l.price) * d;
      const part = s.parts.find((p) => p.price === l.price);
      if (part) part.days += d;
      else s.parts.push({ price: l.price, days: d });
      out.set(k, s);
    },
    sums() {
      for (const s of out.values()) s.parts.sort((a, b) => b.price - a.price);
      return out;
    },
  };
}

/** The same for a list that is already in memory. */
export function summarize(listings, start, end, offs) {
  const a = adder(start, end, offs);
  for (const l of listings) a.add(l);
  return a.sums();
}

/** Rupees from paise: ₹420 or ₹420.50. */
export const fmtRs = (paise) => {
  const rs = paise / 100;
  return `₹${rs.toLocaleString("en-IN", { minimumFractionDigits: paise % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
};

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** "12 products · 84 product-days × ₹5 = ₹420" (a mix of prices is listed: "60 × ₹5 + 24 × ₹3"). */
export function describe(s) {
  const head = `${plural(s.products, "product")} · ${plural(s.days, "product-day")}`;
  if (s.parts.length === 1) return `${head} × ${fmtRs(paiseOf(s.parts[0].price))} = ${fmtRs(s.paise)}`;
  return `${head}: ${s.parts.map((p) => `${p.days} × ${fmtRs(paiseOf(p.price))}`).join(" + ")} = ${fmtRs(s.paise)}`;
}

/** A value that is safe to open in a spreadsheet: text that starts with = + - @ would run as a formula. */
export const csvCell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s) && !/^\+(?:\d ?){8,15}$/.test(s)) s = `'${s}`; // a phone number ("+91 98765 43210") is safe as it is
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
