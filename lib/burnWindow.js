// Which burn days the nightly job still handles by itself, and which are "missed" (older than
// that window and still not burned). Pure date logic: no database, no blockchain, so it is unit-tested.
//
// Days are Indian calendar days as "YYYY-MM-DD" keys.

export const AUTO_WINDOW_DAYS = 60; // the nightly job looks this far back
export const MAX_CATCH_UP_DAYS = 7; // days burned per run, oldest first
export const MISSED_SCAN_DAYS = 400; // how far back the admin warning looks (keeps the query small)

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;
const toUTC = (k) => Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10));
const toKey = (t) => new Date(t).toISOString().slice(0, 10);

/** True for a real calendar day like "2027-02-28" (not "2027-02-31"). */
export function isDayKey(k) {
  return typeof k === "string" && DAY_KEY.test(k) && toKey(toUTC(k)) === k;
}

export const shiftDay = (k, days) => toKey(toUTC(k) + days * DAY_MS);

/** Every day from `from` to `to`, both included, oldest first. */
export function daysBetween(from, to) {
  const out = [];
  for (let t = toUTC(from); t <= toUTC(to); t += DAY_MS) out.push(toKey(t));
  return out;
}

/** The oldest day the nightly job will still burn by itself, given yesterday's key. */
export const autoWindowStart = (yesterday) => shiftDay(yesterday, -AUTO_WINDOW_DAYS);

/**
 * The days that are too old for the nightly job and were never handled.
 * `startDay` is the first burn day, `yesterday` the last finished day, `handled` the days that are
 * already burned, skipped or sent. Returns { days, truncated }: `truncated` means the list was cut
 * at MISSED_SCAN_DAYS and even older days exist.
 */
export function missedDayKeys(startDay, yesterday, handled = new Set()) {
  if (!isDayKey(startDay) || !isDayKey(yesterday) || startDay > yesterday) return { days: [], truncated: false };
  const lastMissed = shiftDay(yesterday, -AUTO_WINDOW_DAYS - 1); // the day just before the window
  if (startDay > lastMissed) return { days: [], truncated: false };
  const scanFrom = shiftDay(lastMissed, -(MISSED_SCAN_DAYS - 1));
  const from = startDay > scanFrom ? startDay : scanFrom;
  return {
    days: daysBetween(from, lastMissed).filter((d) => !handled.has(d)),
    truncated: startDay < scanFrom,
  };
}

/** True if `day` is a finished day that the nightly job no longer picks up (so it needs a manual decision). */
export function isOutsideWindow(day, startDay, yesterday) {
  return isDayKey(day) && isDayKey(startDay) && isDayKey(yesterday) && day >= startDay && day < autoWindowStart(yesterday);
}
