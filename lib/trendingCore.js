// The admin's "Trending" page: how products are scored and sorted into most / medium / least trending. Pure (no database).
// Score = likes + shares (clicks are ignored), with un-likes taken off. Ranked per day shown, so a new product isn't unfairly low.
import { addDays, dayDiff } from "./dealsBillingCore.js";

export const WINDOWS = [7, 30, 90];
export const PER_GROUP = 5;
export const DEFAULT_MIN_LIVE = 3;

/** The n day keys ending today, oldest first. */
export const windowKeys = (today, n) => Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)));

/** How many of the window's days a product was listed: from its first day to its last (or today). */
export function liveDaysIn(keys, from, to) {
  const lo = from && from > keys[0] ? from : keys[0];
  const hi = to && to < keys[keys.length - 1] ? to : keys[keys.length - 1];
  return hi < lo ? 0 : dayDiff(lo, hi) + 1;
}

/** Totals and the per-day figure of one product. `t`: { likes, unlikes, shares } added up over the window. */
export function scoreOf(t, liveDays) {
  const net = Math.max(0, (t.likes || 0) - (t.unlikes || 0) + (t.shares || 0)); // never below 0 (a like given before the daily counts began can be taken back later)
  return { likes: t.likes || 0, unlikes: t.unlikes || 0, shares: t.shares || 0, net, liveDays, perDay: liveDays > 0 ? net / liveDays : 0 };
}

/** Best first: per day, then total, then (with the same score) the one listed longer is stronger, but with no activity at all the one listed longer is weaker, then name (so the order never jumps about). Only products listed long enough. */
export function rankProducts(items, minLive = DEFAULT_MIN_LIVE) {
  const ranked = items.filter((p) => p.liveDays >= minLive);
  ranked.sort((a, b) => b.perDay - a.perDay || b.net - a.net || (a.perDay > 0 ? b.liveDays - a.liveDays : a.liveDays - b.liveDays) || String(a.name).localeCompare(String(b.name)));
  return { ranked, tooNew: items.length - ranked.length };
}

/** From a ranked list: the best few, the few in the middle, and the weakest few (weakest first). Never the same product twice. */
export function pickGroups(ranked, per = PER_GROUP) {
  const n = ranked.length;
  if (n < 3) return { top: ranked.slice(), mid: [], low: [] };
  const k = Math.min(per, Math.floor(n / 3));
  const start = Math.floor((n - k) / 2);
  return { top: ranked.slice(0, k), mid: ranked.slice(start, start + k), low: ranked.slice(n - k).reverse() };
}

/** Daily likes + shares for each day key, from rows [{ day, likes, shares }]. */
export function dailySeries(rows, keys) {
  const by = new Map(rows.map((r) => [r.day, (r.likes || 0) + (r.shares || 0)]));
  return keys.map((k) => by.get(k) || 0);
}

export const cleanWindow = (v) => (WINDOWS.includes(Number(v)) ? Number(v) : 30);
export const cleanMinLive = (v) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 30 ? n : DEFAULT_MIN_LIVE;
};

/** A moving average over `span` days (the figure of each day averaged with the days before it), to read a long window without the day-to-day jumps. */
export function smooth(values, span) {
  if (span <= 1) return values.slice();
  return values.map((_, i) => {
    const part = values.slice(Math.max(0, i - span + 1), i + 1);
    return Math.round((part.reduce((a, b) => a + b, 0) / part.length) * 10) / 10;
  });
}

/** Is a product going up, down or staying about the same? Compares the last third of the window with the first third. "none": no activity at all. */
export function trendOf(values) {
  if (!values.some((v) => v > 0)) return "none";
  const third = Math.max(1, Math.floor(values.length / 3));
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const before = avg(values.slice(0, third));
  const now = avg(values.slice(-third));
  if (now > before * 1.25 + 0.05) return "up";
  if (now < before * 0.75 - 0.05) return "down";
  return "flat";
}

/** The busiest day: { day, value }, or null when nothing happened. */
export function bestDay(values, keys) {
  let at = -1;
  values.forEach((v, i) => {
    if (v > 0 && (at < 0 || v > values[at])) at = i;
  });
  return at < 0 ? null : { day: keys[at], value: values[at] };
}

/** How many days to average so a long window reads as a smooth line: none up to 14 days, 3 up to 60, else 7. */
export const smoothSpan = (days) => (days > 60 ? 7 : days > 14 ? 3 : 1);
