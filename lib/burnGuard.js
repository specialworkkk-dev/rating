// Rules that keep the daily RBT burn honest. Pure functions (no database), so `npm test` covers them.

export const DEFAULT_PER_SHOP_DAILY = 300; // ratings one shop can earn burn for in a day
export const DEFAULT_MAX_PER_DAY = 100_000; // RBT
export const DEFAULT_HOLD_MIN = 1000; // a day this big (counted ratings) is looked at before it burns
export const DEFAULT_HOLD_RATIO = 3; // ...when it is also this many times the recent normal
export const HOLD_HISTORY_DAYS = 14;

/** Total counted ratings for a day: each shop counts at most `cap`. `perShop` is a list of numbers. */
export function cappedTotal(perShop, cap) {
  let counted = 0;
  let raw = 0;
  let capped = 0;
  for (const n of perShop || []) {
    const v = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    raw += v;
    counted += Math.min(v, cap);
    if (v > cap) capped += 1;
  }
  return { counted, raw, capped };
}

/**
 * Like cappedTotal, but a shop can have its own cap. `rows` = [{ shopId, n }], `capFor(shopId)` = that shop's cap.
 * Shops without a Google listing that use the signed QR get a lower cap (see lariDailyCap).
 */
export function cappedTotalBy(rows, capFor) {
  let counted = 0;
  let raw = 0;
  let capped = 0;
  for (const r of rows || []) {
    const v = Number.isFinite(r?.n) && r.n > 0 ? Math.floor(r.n) : 0;
    const cap = capFor(String(r.shopId));
    raw += v;
    counted += Math.min(v, cap);
    if (v > cap) capped += 1;
  }
  return { counted, raw, capped };
}

/** The daily limit for a shop with no Google listing: half the normal one (at least 1). Their ratings are harder to check. */
export const lariDailyCap = (perShopDaily) => Math.max(1, Math.floor(perShopDaily / 2));

/**
 * Should this day wait for the admin before it burns?
 * `history` = counted ratings of the recent burned days (any order). With no history the "normal" is 0,
 * so the first big day is always looked at once.
 * @returns {{ hold: boolean, normal: number }}
 */
export function spikeCheck({ counted, history = [], holdMin = DEFAULT_HOLD_MIN, holdRatio = DEFAULT_HOLD_RATIO }) {
  const days = history.filter((n) => Number.isFinite(n) && n >= 0).slice(0, HOLD_HISTORY_DAYS);
  const normal = days.length ? days.reduce((a, b) => a + b, 0) / days.length : 0;
  const hold = holdMin > 0 && counted >= holdMin && counted >= holdRatio * Math.max(1, normal);
  return { hold, normal: Math.round(normal * 10) / 10 };
}

/** RBT for a day: counted ratings x per-rating amount, never above the daily cap. */
export const burnTokens = (counted, perRating, maxPerDay) => Math.min(counted * perRating, maxPerDay);

/** The first day the ticket rule applies: the day AFTER the switch was turned on (whole days only). */
export function ticketsFromDay(switchedOnAt, istDayKeyOf, addDays) {
  if (!switchedOnAt) return null;
  const d = new Date(switchedOnAt);
  return Number.isNaN(d.getTime()) ? null : addDays(istDayKeyOf(d), 1);
}
