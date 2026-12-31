// The fixed monthly price of a lari wala: what is used, owed or left over when the admin stops showing the shop, and what its due date is when it
// comes back. Pure (no database), so tests and the browser can use it.
//
// A payment covers the days up to its due date (that day is the first one of the next payment). The day a shop is stopped and the day it comes
// back both count as shown, as everywhere else (lib/offDaysCore.js).
import { addDays, addMonthToKey, dayDiff } from "./dealsBillingCore.js";
import { istToday } from "./dealsCore.js";

/** The day a stopped shop was last shown, or null when it is not stopped. */
export function stoppedOn(shop) {
  if (shop?.status !== "paused") return null;
  const at = shop.pausedAt || shop.updatedAt;
  return at ? istToday(new Date(at)) : istToday();
}

/**
 * Where the money stands if `day` is the last day the shop is shown. Null without a price or due date. Otherwise
 *  { state: "owes", days, rupees }                 shown for `days` that are not paid
 *  { state: "left", days, rupees, used, of }       `days` still to come; `used` of the `of` days of the running month are used
 *  { state: "even", days: 0, rupees: 0 }           used up to the last paid day
 * Rupees are rounded to a whole rupee.
 */
export function feeMoney({ fee, due, day }) {
  if (!(fee > 0) || !due || !day) return null;
  let part = 0; // in months
  if (due <= day) {
    let n = 0;
    while (addMonthToKey(due, n + 1) <= day) n++;
    const start = addMonthToKey(due, n);
    part = n + (dayDiff(start, day) + 1) / dayDiff(start, addMonthToKey(due, n + 1));
    return { state: "owes", days: dayDiff(due, day) + 1, rupees: Math.round(fee * part) };
  }
  const days = dayDiff(day, due) - 1;
  if (days === 0) return { state: "even", days: 0, rupees: 0 };
  let n = 0; // whole months ahead
  while (addMonthToKey(due, -(n + 1)) > day) n++;
  const start = addMonthToKey(due, -(n + 1));
  const end = addMonthToKey(due, -n);
  const of = dayDiff(start, end);
  const used = dayDiff(start, day) + 1;
  return { state: "left", days, rupees: Math.round(fee * (n + (of - used) / of)), used, of };
}

/** The money of a shop as it stands today (a stopped shop: on the day it was stopped), with `known`: the app has the payment for the days left. */
export function moneyOf(shop, today = istToday()) {
  const day = stoppedOn(shop) || today;
  const known = Boolean(shop.dealsLastPay?.to && shop.dealsLastPay.to === shop.dealsDue);
  const paidAhead = known && shop.dealsDue > day; // (what is left over is worth what was paid for it, also when the price has changed since)
  const m = feeMoney({ fee: paidAhead ? shop.dealsLastPay.amount : shop.dealsFee, due: shop.dealsDue, day });
  return m && { ...m, known, settled: (shop.status === "paused" && shop.dealsStop?.settled) || null };
}

/**
 * The due date of a stopped shop that is shown again: moved on by the days it was hidden, so unused days are not lost and hidden days are never
 * counted as late. Once the money was settled (given back, or the used days were paid) a new month starts today.
 */
export function dueWhenBack(shop, today = istToday()) {
  if (!shop.dealsDue) return null;
  if (shop.dealsStop?.settled) return today;
  return addDays(shop.dealsDue, Math.max(0, dayDiff(stoppedOn(shop) || today, today) - 1));
}

/** Does the shop still owe its fixed price, as of `today`? A stopped shop: only the days it was shown, until that is settled. */
export function isLate(shop, today = istToday()) {
  if (!(shop.dealsFee > 0) || !shop.dealsDue) return false;
  return shop.status === "paused" ? moneyOf(shop, today)?.state === "owes" && !shop.dealsStop?.settled : shop.dealsDue < today;
}

/** The same as a database update: what else changes when a stopped shop comes back. */
export function backUpdate(shop, today = istToday()) {
  if (shop?.status !== "paused" || !(shop.dealsFee > 0)) return { set: {}, unset: {} };
  const due = dueWhenBack(shop, today);
  const paid = due && !shop.dealsStop?.settled && shop.dealsLastPay?.to === shop.dealsDue;
  return { set: { ...(due ? { dealsDue: due } : {}), ...(paid ? { "dealsLastPay.to": due } : {}) }, unset: { dealsStop: "" } };
}

/** What a stopped shop goes back to: { status } or { over: the date its trial or plan ended } when it would stay hidden. */
export function backStatus(shop, now = new Date()) {
  const status = shop.pausedFrom === "active" || shop.paidUntil ? "active" : shop.pausedFrom === "trial" || shop.trialEndsAt ? "trial" : "active";
  const end = status === "active" ? shop.paidUntil : shop.trialEndsAt;
  return end && new Date(end) <= now ? { over: new Date(end).toISOString() } : { status };
}

/** The most months an admin can say a shop had paid before payments were recorded. */
export const BEFORE_MAX = 120;

/**
 * Who paid again. `shops`: [{ id, name, paid (months in all), due, fee, stopped, gone }].
 * Each gets `next`: "no" (the paid month is over, or the shop was stopped or deleted, without another payment) or "waiting" (not over yet).
 */
export function withNext(shops, today) {
  return shops.map((s) => ({ ...s, next: s.gone || s.stopped || (s.fee > 0 && s.due && s.due < today) ? "no" : "waiting" }));
}

/** One line per month number: of the shops that paid month n and whose month is over, how many paid month n + 1. */
export function repeatSteps(shops, max = 12) {
  const out = [];
  for (let n = 1; n <= max; n++) {
    const paid = shops.filter((s) => s.paid >= n);
    if (!paid.length) break;
    const again = paid.filter((s) => s.paid > n).length;
    const no = paid.filter((s) => s.paid === n && s.next === "no").length;
    out.push({ n, paid: paid.length, again, no, waiting: paid.length - again - no, percent: again + no ? Math.round((100 * again) / (again + no)) : null });
  }
  return out;
}
