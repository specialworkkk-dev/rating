// "Your plan ends soon": when a live shop is close to the end of its free trial or paid period. Pure, so tests can use it.
import { activeUntil } from "./shop.js";

/** From this many days before the end, owners (and lari wala) see the renew pop-up. */
export const WARN_DAYS = 7;

/** Lari wala on a fixed monthly price: the payment pop-up shows from this many days before the due date, up to the due date itself. */
export const PAY_WARN_DAYS = 2;

const IST_MS = 5.5 * 3_600_000;
const DAY_MS = 86_400_000;
/** The calendar day in India for a moment, as a day number (so differences are whole days). */
const istDayNumber = (t) => Math.floor((t + IST_MS) / DAY_MS);

/** The day as "2026-12-23" in India (used to show the pop-up at most once a day). */
export const istDayKey = (t = Date.now()) => new Date(t + IST_MS).toISOString().slice(0, 10);

/**
 * null when nothing is ending soon (not live, no end date, or more than WARN_DAYS away).
 * Otherwise { kind: "trial" | "plan", daysLeft, endsOn } where daysLeft is 0 on the last day and endsOn is that day's date.
 */
export function planEnding(shop, now = new Date(), warnDays = WARN_DAYS) {
  const until = activeUntil(shop, now);
  if (!until) return null;
  const end = new Date(until).getTime();
  const daysLeft = istDayNumber(end) - istDayNumber(now.getTime());
  if (daysLeft < 0 || daysLeft > warnDays) return null;
  return { kind: shop.status === "trial" ? "trial" : "plan", daysLeft, endsOn: istDayKey(end) };
}

/** The same for a fixed monthly price: null, or { kind: "payment", daysLeft, endsOn, fee } when the payment is due today or in the next two days. */
export function paymentEnding(shop, now = new Date()) {
  if (!(shop.dealsFee > 0) || !shop.dealsDue) return null;
  const daysLeft = Math.round((Date.parse(`${shop.dealsDue}T00:00:00Z`) - Date.parse(`${istDayKey(now.getTime())}T00:00:00Z`)) / DAY_MS);
  return daysLeft >= 0 && daysLeft <= PAY_WARN_DAYS ? { kind: "payment", daysLeft, endsOn: shop.dealsDue, fee: shop.dealsFee } : null;
}
