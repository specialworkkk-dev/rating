// The days a shop was off (paused by the admin, its plan or trial over, or Nearby Deals switched off for it): customers can't see its products
// then, so those days are not charged, and a paid boost loses them. Pure (no database), so tests can use it.
//
// The days are worked out, not counted by a nightly job: the time that is running now follows from the shop's own dates, and a time that is over is
// written down (`offDays`) at the moment the admin switches the shop on again, because renewing the plan overwrites those dates.
// Days are India calendar days "YYYY-MM-DD". The day a shop goes off still counts as shown (it was, for part of it), and so does the day it comes back.
import { addDays } from "./dealsBillingCore.js";
import { istToday } from "./dealsCore.js";

/** What has to be read of a shop for `offPeriods`. */
export const OFF_FIELDS = "status trialEndsAt paidUntil pausedAt pausedFrom updatedAt offDays shownOn dealsLimit dealsOffFrom";

const dayAfter = (date) => addDays(istToday(new Date(date)), 1);

/** When its trial or paid time ends, or ended. A shop whose plan ran out and was paused later has been off since the plan ran out. */
function planEnd(shop) {
  const plan = shop.status === "paused" ? shop.pausedFrom : shop.status;
  return (plan === "trial" ? shop.trialEndsAt : plan === "active" ? shop.paidUntil : null) || null;
}

/** Is it switched off now, for whatever reason? (offFrom says from which day that counts: on the day itself the shop was still shown for a part.) */
const isDark = (shop, today) => shop.status === "paused" || Boolean(shop.dealsOffFrom) || shop.dealsLimit === 0 || Boolean(planEnd(shop) && istToday(new Date(planEnd(shop))) < today);

/** The first day this shop is not shown at all, from its dates as they are now. It can be ahead (a plan that ends next week). Null: no end in sight. */
export function offFrom(shop) {
  const starts = [];
  const end = planEnd(shop);
  if (end) starts.push(dayAfter(end));
  // (What was paused or switched off before the day of it was kept counts from the shop's last change.)
  if (shop.status === "paused" && (shop.pausedAt || shop.updatedAt)) starts.push(dayAfter(shop.pausedAt || shop.updatedAt));
  if (shop.dealsOffFrom) starts.push(shop.dealsOffFrom);
  else if (shop.dealsLimit === 0 && shop.updatedAt) starts.push(dayAfter(shop.updatedAt));
  if (!starts.length) return null;
  const first = starts.sort()[0];
  return shop.shownOn && first <= shop.shownOn ? addDays(shop.shownOn, 1) : first; // it was seen to be on that day, whatever date was typed since
}

/** Every time this shop was or is off: [{ from, to }], `to` null = no end yet. */
export function offPeriods(shop) {
  if (!shop) return [];
  const from = offFrom(shop);
  return [...(shop.offDays || []).map((p) => ({ from: p.from, to: p.to })), ...(from ? [{ from, to: null }] : [])];
}

/**
 * The admin changed a shop's plan, pause or Nearby Deals switch: what to write down so the days it was off are not forgotten.
 * Returns { period, shownOn }: `period` to add to `offDays` (or null), `shownOn` to store (or null to leave it).
 */
export function offChange(before, after, today = istToday()) {
  const was = offFrom(before);
  const is = offFrom(after);
  const wasOn = !was || was > today;
  const isOn = (!is || is > today) && (wasOn || !isDark(after, today)); // (one reason gone, but another still keeps it off: not shown today either)
  let period = null;
  if (!wasOn) {
    const to = isOn ? addDays(today, -1) : [is ? addDays(is, -1) : today, today].sort()[0]; // still off, but its dates now say it began later
    if (was <= to) period = { from: was, to };
  }
  const shownOn = wasOn || isOn ? today : is && is < was ? addDays(was, -1) : null; // (dates moved back later never make days free that were shown)
  return { period, shownOn };
}

/** The same as a database update: spread into `$set` and `$push`. */
export function offUpdate(before, after, today = istToday()) {
  const { period, shownOn } = offChange(before, after, today);
  // Switched off before the day of it was kept: write it down now, this change moves `updatedAt`.
  const old = after.dealsLimit === 0 && !after.dealsOffFrom && before.dealsLimit === 0 && before.updatedAt ? { dealsOffFrom: dayAfter(before.updatedAt) } : {};
  const set = { ...old, ...(shownOn ? { shownOn } : {}) };
  // Back on a day that was already written down as off (several changes on one day): that day counts as shown after all.
  const kept = before.offDays || [];
  if (!isDark(after, today) && kept.some((p) => p.to >= today)) {
    const cut = kept.map((p) => ({ from: p.from, to: p.to >= today ? addDays(today, -1) : p.to })).filter((p) => p.to >= p.from);
    return { set: { ...set, offDays: [...cut, ...(period ? [period] : [])] }, push: {} };
  }
  return { set, push: period ? { $push: { offDays: period } } : {} };
}

/** The database update for a new product limit: 0 switches Nearby Deals off for the shop, more than 0 on again. `before`: its OFF_FIELDS. */
export function limitUpdate(before, dealsLimit, today = istToday()) {
  const on = dealsLimit > 0;
  if (on === before.dealsLimit > 0) return { $set: { dealsLimit } };
  const dealsOffFrom = on ? undefined : addDays(today, 1);
  const { set, push } = offUpdate(before, { ...before, dealsLimit, dealsOffFrom }, today);
  return { $set: { dealsLimit, ...set, ...(on ? {} : { dealsOffFrom }) }, ...(on ? { $unset: { dealsOffFrom: "" } } : {}), ...push };
}

/**
 * A switch (one banner paused, all banners off) whose off times are kept in a list: the times as they stand. When it is off but that was not
 * written down (it was switched off before the list was kept), it counts from `at`, its last change.
 */
export function switchTimes(list, off, at) {
  const out = (list || []).map((p) => ({ from: p.from, to: p.to ?? null }));
  if (off && at && !out.some((p) => p.to === null)) out.push({ from: dayAfter(at), to: null });
  return out;
}

/** The list to store when that switch is pressed. Pressing it the way it already is changes nothing. */
export function pressSwitch(list, wasOff, at, off, today = istToday()) {
  const now = switchTimes(list, wasOff, at);
  if (off === Boolean(wasOff)) return now;
  if (off) return [...now, { from: addDays(today, 1), to: null }];
  return now.map((p) => (p.to === null ? { from: p.from, to: addDays(today, -1) } : p)).filter((p) => p.to >= p.from);
}
