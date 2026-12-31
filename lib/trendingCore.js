// The admin's "Trending" page: how products are scored and sorted into most / medium / least trending. Pure (no database).
// Points = likes + shares + 3 for each map tap (clicks are ignored), with un-likes taken off. Ranked per day shown, so a new product isn't unfairly low.
import { addDays, dayDiff, daysIn } from "./dealsBillingCore.js";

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

/** What one tap on Directions (the map opened from the product) is worth, next to 1 for a like or a share: that customer is about to go and buy it. */
export const MAP_POINTS = 3;

/** The points of some counts { likes, unlikes, shares, directions }. */
export const pointsOf = (t) => (t.likes || 0) - (t.unlikes || 0) + (t.shares || 0) + (t.directions || 0) * MAP_POINTS;

/** Totals and the per-day figure of one product. `t`: { likes, unlikes, shares, directions } added up over the window. `net`: its points. */
export function scoreOf(t, liveDays) {
  const net = Math.max(0, pointsOf(t)); // never below 0 (a like given before the daily counts began can be taken back later)
  return { likes: t.likes || 0, unlikes: t.unlikes || 0, shares: t.shares || 0, directions: t.directions || 0, net, liveDays, perDay: liveDays > 0 ? net / liveDays : 0 };
}

/** Days of an average product that every product starts with, so 3 likes in 3 days don't beat 28 likes in 30. */
export const START_DAYS = 3;

/**
 * Gives every item its `score`: points per day, pulled towards the average of all while it is new. With each day listed the pull
 * gets weaker.
 */
export function withScores(items) {
  const days = items.reduce((t, p) => t + p.liveDays, 0);
  const average = days ? items.reduce((t, p) => t + p.net, 0) / days : 0;
  return items.map((p) => ({ ...p, score: (p.net + average * START_DAYS) / (p.liveDays + START_DAYS) }));
}

/** Best first: those with any points, by score (or per day), then total, then (with the same score) the one listed longer is stronger, but with no activity at all the one listed longer is weaker, then name (so the order never jumps about). Only products listed long enough. */
export function rankProducts(items, minLive = DEFAULT_MIN_LIVE) {
  const ranked = items.filter((p) => p.liveDays >= minLive);
  const by = (p) => (p.net > 0 ? (p.score ?? p.perDay) : -1);
  ranked.sort((a, b) => by(b) - by(a) || b.net - a.net || (a.net > 0 ? b.liveDays - a.liveDays : a.liveDays - b.liveDays) || String(a.name).localeCompare(String(b.name)));
  return { ranked, tooNew: items.length - ranked.length };
}

/**
 * From a ranked list: the best few, the few in the middle, and the weakest few (weakest first). Never the same product twice, and one that nobody
 * liked, shared or went to is never called "most" or "medium".
 */
export function pickGroups(ranked, per = PER_GROUP) {
  const n = ranked.length;
  const active = ranked.filter((p) => p.net > 0);
  if (n < 3) return { top: active, mid: [], low: ranked.filter((p) => !(p.net > 0)) };
  const k = Math.min(per, Math.floor(n / 3));
  const top = active.slice(0, k);
  const rest = ranked.slice(top.length);
  const low = rest.slice(-k).reverse();
  const between = rest.slice(0, rest.length - low.length).filter((p) => p.net > 0);
  const m = Math.min(k, between.length);
  const start = Math.floor((between.length - m) / 2);
  return { top, mid: between.slice(start, start + m), low };
}

/** Points given on each day key (a like taken back is not taken off here), from rows [{ day, likes, shares, directions }]; rows of one day (several listings) are added up. */
export function dailySeries(rows, keys) {
  const by = new Map();
  for (const r of rows) by.set(r.day, (by.get(r.day) || 0) + pointsOf({ ...r, unlikes: 0 }));
  return keys.map((k) => by.get(k) || 0);
}

export const cleanWindow = (v) => (WINDOWS.includes(Number(v)) ? Number(v) : 30);
/** An area key from the address (lib/regionCore.js), or "". */
export const cleanArea = (v) => (typeof v === "string" && v.length <= 80 ? v : "");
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

/**
 * One line per product from all its listings (`g`: { key, label, items } of groupNames). A day counts once, however many shops had it listed.
 * Each item: { id, name, shopId, shopName, region: { key, label }, from, to, likes, unlikes, shares, directions, net, liveDays, imageUrl, newPrice, ended, removed, hidden }.
 */
export function productLine(g, keys, listed = 6) {
  const list = [...g.items].sort((a, b) => b.net - a.net || Number(a.ended) - Number(b.ended) || b.liveDays - a.liveDays || (a.id < b.id ? -1 : 1));
  const sum = (k) => list.reduce((t, p) => t + p[k], 0);
  const days = daysIn(list.filter((p) => p.from && p.to), keys[0], keys[keys.length - 1]);
  const names = new Map();
  for (const p of list) names.set(p.name.trim().toLowerCase(), { name: p.name.trim(), n: (names.get(p.name.trim().toLowerCase())?.n || 0) + 1 });
  const where = new Map();
  for (const p of list) {
    const w = where.get(p.region.key) || where.set(p.region.key, { label: p.region.label, key: p.region.key, net: 0, shops: new Set() }).get(p.region.key);
    w.net += p.net;
    w.shops.add(p.shopId);
  }
  const live = list.filter((p) => !p.ended && !p.removed && !p.hidden);
  const prices = live.map((p) => p.newPrice).filter((v) => v != null);
  return {
    id: g.key,
    name: g.label,
    ids: list.map((p) => p.id),
    ...scoreOf({ likes: sum("likes"), unlikes: sum("unlikes"), shares: sum("shares"), directions: sum("directions") }, days),
    listings: list.length,
    live: live.length,
    shops: new Set(list.map((p) => p.shopId)).size,
    names: [...names.values()].sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)),
    where: [...where.values()].map((w) => ({ ...w, shops: w.shops.size })).sort((a, b) => b.net - a.net || b.shops - a.shops || a.label.localeCompare(b.label)),
    prices: prices.length ? [Math.min(...prices), Math.max(...prices)] : null,
    imageUrl: list.find((p) => p.imageUrl)?.imageUrl || null,
    items: list.slice(0, listed),
  };
}
