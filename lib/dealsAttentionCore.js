// "Needs attention" in Admin → Deals: for each shop in the Nearby Deals app, what is missing or about to go wrong, so the admin can see it
// at a glance instead of opening every shop. Pure (no database), so tests can use it.
import { dueState } from "./dealsBillingCore.js";
import { distanceKm } from "./dealsCore.js";
import { planEnding } from "./planEnding.js";
import { pauseReason } from "./shop.js";

/** Every thing that can need attention: [key, short label, how serious (1 = customers can't see the shop / vendor is stuck, 2 = soon, 3 = tidy up)]. */
export const FLAGS = [
  ["ended", "Plan ended: products hidden", 1],
  ["trouble", "Vendor can’t sign in", 1],
  ["late", "Monthly price late", 1],
  ["ending", "Plan ends within 7 days", 2],
  ["no_location", "No location", 1],
  ["no_products", "No products yet", 2],
  ["not_opened", "Hasn’t opened the page", 2],
  ["pin_off", "Pin looks far from similar shops", 2],
  ["no_photo", "No shop photo", 3],
  ["no_phone", "No phone for the Call button", 3],
  ["link_off", "Products link is OFF", 3],
];
export const FLAG_LABEL = Object.fromEntries(FLAGS.map(([k, label]) => [k, label]));
const SEVERITY = Object.fromEntries(FLAGS.map(([k, , s]) => [k, s]));

const DAY_MS = 86_400_000;
export const NOT_OPENED_DAYS = 7;
export const PIN_FAR_KM = 1.5;

/** A shop's area written the same way for everyone ("Satellite, Ahmedabad" and "satellite ahmedabad" are one place). */
export const areaKey = (area) => String(area || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** The middle of a sorted list without its item number `skip` (the mean of the two middle ones when their number is even). */
function middleWithout(sorted, skip) {
  const n = sorted.length - 1;
  const at = (i) => sorted[i < skip ? i : i + 1];
  const m = n >> 1;
  return n % 2 ? at(m) : (at(m - 1) + at(m)) / 2;
}
/** Where a value stands in a sorted list that has it. */
function placeOf(sorted, v) {
  let lo = 0;
  for (let hi = sorted.length - 1; lo < hi; ) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * Shops whose pin is far (> PIN_FAR_KM) from the middle of the other shops that wrote the same area, when at least 3 others did.
 * A building with 30 shops on one pin is a tight group, so nobody in it is flagged. It only lists: it never blocks anything.
 * @param shops [{ id, area, loc: { lat, lng } | null }]
 * @returns Set of shop ids
 */
export function pinOutliers(shops, farKm = PIN_FAR_KM) {
  const groups = new Map();
  for (const s of shops) {
    const k = areaKey(s.area);
    if (!k || !s.loc || !Number.isFinite(s.loc.lat) || !Number.isFinite(s.loc.lng)) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(s);
  }
  const out = new Set();
  for (const list of groups.values()) {
    if (list.length < 4) continue; // need 3 others to say who is the odd one
    const lats = list.map((x) => x.loc.lat).sort((a, b) => a - b);
    const lngs = list.map((x) => x.loc.lng).sort((a, b) => a - b);
    for (const s of list) {
      const mid = { lat: middleWithout(lats, placeOf(lats, s.loc.lat)), lng: middleWithout(lngs, placeOf(lngs, s.loc.lng)) }; // of the others
      if (distanceKm(mid, s.loc) > farKm) out.add(s.id);
    }
  }
  return out;
}

/**
 * The flags for one shop.
 * @param s { id, status, trialEndsAt, paidUntil, dealsLimit, dealsFee, dealsDue, dealsPhoto, publicPhone, loc, liveCount,
 *            access: { exists, on, setAt, lastSeenAt } | null, trouble: boolean }
 * @param ctx { now: Date, today: "YYYY-MM-DD", off: Set of shop ids with a far pin }
 */
export function flagsFor(s, { now = new Date(), today, off = new Set() } = {}) {
  const f = [];
  const ended = pauseReason(s, now);
  if (ended === "trial_ended" || ended === "payment_due") f.push("ended");
  if (s.trouble) f.push("trouble");
  const due = s.dealsFee > 0 ? dueState(s.dealsDue, today) : null;
  if (due?.state === "late") f.push("late");
  if (!ended && planEnding(s, now)) f.push("ending");
  if (!(Number.isFinite(s.loc?.lat) && Number.isFinite(s.loc?.lng))) f.push("no_location");
  if (!ended && s.access?.on !== false && !(s.liveCount > 0)) f.push("no_products");
  if (s.access?.on) {
    const seen = s.access.lastSeenAt ? new Date(s.access.lastSeenAt).getTime() : null;
    const since = seen ?? (s.access.setAt ? new Date(s.access.setAt).getTime() : null);
    // never opened: give it 2 days after the password was set; opened before: 7 days of silence
    if (since != null && now.getTime() - since > (seen ? NOT_OPENED_DAYS : 2) * DAY_MS) f.push("not_opened");
  }
  if (off.has(s.id)) f.push("pin_off");
  if (!s.dealsPhoto) f.push("no_photo");
  if (!s.publicPhone) f.push("no_phone");
  if (s.access?.exists && !s.access.on) f.push("link_off");
  return f.sort((a, b) => SEVERITY[a] - SEVERITY[b]);
}

/** How many shops carry each flag: { ended: 2, ... } (only flags that occur). */
export function countFlags(rows) {
  const c = {};
  for (const r of rows) for (const k of r.flags) c[k] = (c[k] || 0) + 1;
  return c;
}

/** The most serious flag's level (1, 2 or 3), for sorting the worst shops first. */
export const worstLevel = (flags) => (flags.length ? Math.min(...flags.map((k) => SEVERITY[k])) : 9);

/** The rows for one chip ("any": every shop with something) and the typed words, in the order they come. */
export function pickRows(rows, { only = "any", q = "" } = {}) {
  const word = q.trim().toLowerCase();
  return rows.filter((r) => (only === "any" ? r.flags.length > 0 : r.flags.includes(only)) && (!word || `${r.name} ${r.area}`.toLowerCase().includes(word)));
}

export const ATTENTION_PAGE = 100; // shops on one page of the list
const SEND_ALL = 300; // up to this many shops with something go to the browser at once, which then does the chips and the search itself

/**
 * What the page gets: the chips' numbers (over every shop) and one page of the rows that fit.
 * `whole`: these are all the shops that need something, so the browser needs no more answers from the server.
 */
export function attentionView({ rows, counts, total, at: readAt }, { only = "any", q = "", page = 1 } = {}) {
  const fit = pickRows(rows, { only, q });
  const any = rows.reduce((n, r) => n + (r.flags.length > 0), 0);
  const head = { counts, total, at: readAt, any, found: fit.length, per: ATTENTION_PAGE };
  if (only === "any" && !q.trim() && fit.length <= SEND_ALL) return { ...head, rows: fit, page: 1, pages: 1, whole: true };
  const pages = Math.max(1, Math.ceil(fit.length / ATTENTION_PAGE));
  const at = Math.min(Math.max(1, Math.floor(Number(page)) || 1), pages);
  return { ...head, rows: fit.slice((at - 1) * ATTENTION_PAGE, at * ATTENTION_PAGE), page: at, pages, whole: false };
}
