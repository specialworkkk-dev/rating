// Boost: a shop pays to be shown first ("Featured shop") or to put its own picture on the Nearby Deals home banner ("Banner").
// The rules that don't need a database: the admin's price table, what a request costs, whether there is room, and what state a booking is in.
// Pure, so tests and the browser can use it. Every number and word here is a default or a limit: the admin sets the real ones (Admin → Deals → Boost).
import { distanceKm, endOfIstDay, istToday } from "./dealsCore.js";
import { daysIn } from "./dealsBillingCore.js";
import { cleanPhone } from "./phone.js";

export const BOOST_TYPES = ["featured", "banner"];
export const TYPE_NAMES = { featured: "Featured shop", banner: "Banner" };
export const MAX_AREAS = 8;
export const MAX_DURATIONS = 8;
export const MAX_DAYS = 90;
export const MAX_PRICE = 1_000_000;
export const MAX_AHEAD = 90;
export const MAX_AREA_KM = 200;
export const MAX_OPEN_REQUESTS = 6; // one shop can have this many requests waiting (asked or approved) at once
export const DAY_MS = 86_400_000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const ID_RE = /^[a-z0-9]{1,12}$/;

/** What the admin sees before changing anything: three areas, three lengths, no prices (so nothing is offered until prices are set). */
export const DEFAULT_CONFIG = {
  types: { featured: true, banner: true },
  areas: [
    { id: "near", label: "Around my shop (2 km)", km: 2 },
    { id: "area", label: "My area (5 km)", km: 5 },
    { id: "city", label: "Whole city", km: null },
  ],
  durations: [1, 7, 30],
  prices: {}, // "featured|near|7": 199 (rupees). A missing price means that choice is not offered.
  caps: { "featured|near": 3, "featured|area": 3, "featured|city": 3, "banner|near": 3, "banner|area": 3, "banner|city": 3 }, // most boosts running at once that overlap (blank = no limit)
  approval: true, // the admin checks every request before the owner is told to pay
  maxAheadDays: 30, // how far ahead an owner can book
  pay: { upi: "", name: "", note: "" },
  phone: "", // shown to the owner: "tell us after you pay"
  terms: "",
};

const oneLine = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const wholeNumber = (v) => (typeof v === "number" ? v : typeof v === "string" && /^\d{1,9}$/.test(v.trim()) ? Number(v.trim()) : NaN);

export const priceKey = (type, areaId, days) => `${type}|${areaId}|${days}`;
export const capKey = (type, areaId) => `${type}|${areaId}`;

/** A real "YYYY-MM-DD" day, or null. */
export const dayKey = (v) => (typeof v === "string" && DAY_RE.test(v) && endOfIstDay(v) ? v : null);
export const addDays = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
/** The last day of a booking that starts on `startsOn` and runs `days` days (both days count). */
export const endDay = (startsOn, days) => addDays(startsOn, days - 1);

/**
 * Check what the admin typed. Returns { data } (the cleaned settings) or { error }.
 * Unknown areas / lengths in the price table are dropped; a blank or missing price means "not offered".
 */
export function cleanBoostConfig(input) {
  const b = input && typeof input === "object" ? input : {};
  const types = {};
  for (const t of BOOST_TYPES) types[t] = b.types && typeof b.types === "object" ? b.types[t] !== false : true;

  if (!Array.isArray(b.areas) || b.areas.length < 1) return { error: "Add at least one area" };
  if (b.areas.length > MAX_AREAS) return { error: `At most ${MAX_AREAS} areas` };
  const areas = [];
  const seen = new Set();
  for (const a of b.areas) {
    const label = oneLine(a?.label, 40);
    if (!label) return { error: "Every area needs a name" };
    let id = typeof a.id === "string" && ID_RE.test(a.id) ? a.id : "";
    if (!id || seen.has(id)) {
      id = `a${Math.random().toString(36).slice(2, 8)}`;
      while (seen.has(id)) id = `a${Math.random().toString(36).slice(2, 8)}`;
    }
    seen.add(id);
    let km = null;
    const raw = a.km;
    if (raw !== null && raw !== undefined && raw !== "") {
      const n = Number(raw);
      if (!Number.isFinite(n) || n < 1 || n > MAX_AREA_KM) return { error: `An area’s radius must be 1 to ${MAX_AREA_KM} km (or empty for the whole app)` };
      km = Math.round(n * 10) / 10;
    }
    areas.push({ id, label, km });
  }

  if (!Array.isArray(b.durations) || b.durations.length < 1) return { error: "Add at least one length of time" };
  const durations = [...new Set(b.durations.map(wholeNumber))];
  if (durations.some((d) => !Number.isInteger(d) || d < 1 || d > MAX_DAYS)) return { error: `A length of time must be 1 to ${MAX_DAYS} days` };
  if (durations.length > MAX_DURATIONS) return { error: `At most ${MAX_DURATIONS} lengths of time` };
  durations.sort((x, y) => x - y);

  const prices = {};
  const given = b.prices && typeof b.prices === "object" ? b.prices : {};
  for (const t of BOOST_TYPES) {
    for (const a of areas) {
      for (const d of durations) {
        const v = given[priceKey(t, a.id, d)];
        if (v === undefined || v === null || v === "") continue;
        const n = wholeNumber(v);
        if (!Number.isInteger(n) || n < 0 || n > MAX_PRICE) return { error: `A price must be a whole number of rupees from 0 to ${MAX_PRICE}` };
        prices[priceKey(t, a.id, d)] = n;
      }
    }
  }

  const caps = {};
  const gc = b.caps && typeof b.caps === "object" ? b.caps : {};
  for (const t of BOOST_TYPES) {
    for (const a of areas) {
      const v = gc[capKey(t, a.id)];
      if (v === undefined || v === null || v === "") continue;
      const n = wholeNumber(v);
      if (!Number.isInteger(n) || n < 1 || n > 1000) return { error: "“At most running together” must be a whole number from 1 to 1000 (or empty for no limit)" };
      caps[capKey(t, a.id)] = n;
    }
  }

  const ahead = b.maxAheadDays === undefined || b.maxAheadDays === "" ? DEFAULT_CONFIG.maxAheadDays : wholeNumber(b.maxAheadDays);
  if (!Number.isInteger(ahead) || ahead < 0 || ahead > MAX_AHEAD) return { error: `“Book up to” must be 0 to ${MAX_AHEAD} days ahead` };

  const p = b.pay && typeof b.pay === "object" ? b.pay : {};
  const pay = { upi: oneLine(p.upi, 60), name: oneLine(p.name, 60), note: oneLine(p.note, 300) };
  let phone = "";
  if (oneLine(b.phone, 30)) {
    const r = cleanPhone(b.phone);
    if (r.error) return { error: `Phone number: ${r.error}` };
    phone = r.value;
  }
  const terms = typeof b.terms === "string" ? b.terms.replace(/\r/g, "").trim().slice(0, 1500) : "";
  return { data: { types, areas, durations, prices, caps, approval: b.approval !== false, maxAheadDays: ahead, pay, phone, terms } };
}

/** The settings with every missing piece filled from the defaults (a stored copy from an older version stays usable). */
export function fullConfig(stored) {
  const r = stored && typeof stored === "object" ? cleanBoostConfig(stored) : null;
  return r?.data ? r.data : cleanBoostConfig(DEFAULT_CONFIG).data;
}

/**
 * What an owner may choose: for one type, the areas that have at least one price, each with its prices by length.
 * [{ id, label, km, prices: { 7: 199, 30: 499 } }]
 */
export function offersFor(cfg, type) {
  if (!cfg?.types?.[type]) return [];
  const out = [];
  for (const a of cfg.areas) {
    const prices = {};
    for (const d of cfg.durations) {
      const v = cfg.prices[priceKey(type, a.id, d)];
      if (Number.isInteger(v)) prices[d] = v;
    }
    if (Object.keys(prices).length) out.push({ id: a.id, label: a.label, km: a.km, prices });
  }
  return out;
}

/** What the shop pays: the list price less the admin's discount for this shop, rounded to whole rupees. A free boost costs nothing. */
export function priceFor(list, { discountPct = 0, useFree = false } = {}) {
  if (useFree) return 0;
  const p = Number.isFinite(discountPct) ? Math.min(100, Math.max(0, discountPct)) : 0;
  return Math.max(0, Math.round(list * (1 - p / 100)));
}

/**
 * Work out one request. `shop` = { discountPct, free } (the admin's per-shop figures).
 * Returns { data: { type, areaId, areaLabel, areaKm, days, startsOn, endsOn, listPrice, price, discountPct, usedFree } } or { error, code }.
 */
export function planBoost({ cfg, type, areaId, days, startsOn, today = istToday(), shop = {}, useFree = false }) {
  if (!BOOST_TYPES.includes(type) || !cfg.types[type]) return { error: "That kind of boost isn’t available", code: "type" };
  const area = cfg.areas.find((a) => a.id === areaId);
  const d = wholeNumber(days);
  const list = area && Number.isInteger(d) ? cfg.prices[priceKey(type, area.id, d)] : undefined;
  if (!area || !Number.isInteger(list)) return { error: "That choice isn’t offered. Please choose again.", code: "price" };
  const start = dayKey(startsOn);
  if (!start) return { error: "Choose a start day", code: "dates" };
  if (start < today) return { error: "The start day can’t be in the past", code: "dates" };
  if (daysBetween(today, start) > cfg.maxAheadDays) return { error: `You can book up to ${cfg.maxAheadDays} days ahead`, code: "dates" };
  if (useFree && !(shop.free > 0)) return { error: "You have no free boost left", code: "free" };
  const discountPct = shop.discountPct > 0 ? Math.min(100, shop.discountPct) : 0;
  return {
    data: {
      type,
      areaId: area.id,
      areaLabel: area.label,
      areaKm: area.km,
      days: d,
      startsOn: start,
      endsOn: endDay(start, d),
      listPrice: list,
      price: priceFor(list, { discountPct, useFree }),
      discountPct: useFree ? 0 : discountPct,
      usedFree: Boolean(useFree),
    },
  };
}

/** A booking's lasting state, for the lists: the stored status, made precise by the dates. */
export function boostState(b, today = istToday()) {
  if (b.status === "paid") return b.endsOn < today ? "ended" : b.startsOn > today ? "scheduled" : "live";
  if ((b.status === "requested" || b.status === "approved") && b.endsOn < today) return "lapsed"; // nobody settled it before it was due
  return b.status;
}

/** Whether a booking holds a place (so it counts against "most running together"). A request nobody has accepted yet does not. */
export function holdsPlace(b, today = istToday()) {
  if (b.status === "paid") return b.endsOn >= today;
  if (b.status === "approved") return b.startsOn >= today; // an approved booking that was never paid frees its place when its start day passes
  return false;
}

/**
 * A shop with no running product on a day has nothing to show that day: it is not in "Sponsored", and its banner opens an empty page. So do
 * its products last as long as the boost? `products` = the ones customers can see now, [{ id, till }] (till = the product's last day).
 * Returns null when they do (or the boost is over), else { state, until, startsOn, endsOn, target, keep, extraDays }:
 * state "none" (nothing running) | "tonight" (the last one ends today) | "ends"; until = the last day with a product; target = the last day
 * they may be kept to (the boost's last day, or as far as one product may run); keep = the ids worth keeping till then; extraDays = the
 * product-days that adds.
 */
export function boostCover({ products, startsOn, endsOn, today, maxDays }) {
  if (!endsOn || endsOn < today) return null;
  const until = (products || []).reduce((m, p) => (p.till > m ? p.till : m), "") || null;
  if (until && until >= endsOn) return null;
  const limit = addDays(today, Math.max(1, maxDays) - 1);
  const target = endsOn < limit ? endsOn : limit;
  const short = (products || []).filter((p) => p.till < target);
  // Worth a button only if it gives a day of the boost something to show that has nothing now.
  const useful = short.length > 0 && target >= startsOn && (!until || target > until);
  return {
    state: !until ? "none" : until === today ? "tonight" : "ends",
    until,
    startsOn,
    endsOn,
    target,
    keep: useful ? short.map((p) => p.id) : [],
    extraDays: useful ? short.reduce((n, p) => n + daysBetween(p.till, target), 0) : 0,
  };
}

/** Of a shop's bookings, the one to warn about: the one that runs longest (a featured shop first when two end together), from the earliest start. */
export function longestBooking(bookings) {
  const list = [...(bookings || [])].sort((a, b) => (a.endsOn === b.endsOn ? Number(b.type === "featured") - Number(a.type === "featured") : a.endsOn < b.endsOn ? 1 : -1));
  if (!list.length) return null;
  return { type: list[0].type, endsOn: list[0].endsOn, startsOn: list.reduce((m, b) => (b.startsOn < m ? b.startsOn : m), list[0].startsOn) };
}

/**
 * While a paid boost (featured shop or banner) is running or still to come, the shop must never be left with nothing to show: at least one product stays
 * running till the boost ends (`till`). `before` / `after` = the products customers can see [{ id, till }], now and if the change is made.
 * True when the change must be refused.
 */
export function breaksHold(before, after, till, today) {
  const running = (list) => list.some((p) => p.till >= today);
  const covers = (list) => list.some((p) => p.till >= till);
  return (running(before) && !running(after)) || (covers(before) && !covers(after));
}

/** How many days a product may be listed: the shop's limit, but always enough to reach the last day of a paid boost (so the owner can swap products). */
export const daysAllowed = (maxDays, till, today = istToday()) => (till ? Math.max(maxDays, daysBetween(today, till) + 1) : maxDays);

/** The product-days added by keeping every product till `till` (for shops that pay per product per day). */
export const holdDays = (products, till) => (products || []).reduce((n, p) => n + Math.max(0, daysBetween(p.till, till)), 0);

/**
 * The admin takes a started boost off: the share of what was paid for the days not used. Today counts as used; nothing is used before the first day.
 * `unseen`: the times customers could not see it (shop off, banner paused); those days are given back too (`lost`, part of `left`).
 */
export function refundFor({ price, days, startsOn }, today = istToday(), unseen = []) {
  const gone = today < startsOn ? 0 : Math.min(days, daysBetween(startsOn, today) + 1);
  const lost = gone > 0 ? daysIn(unseen, startsOn, addDays(startsOn, gone - 1)) : 0;
  const used = gone - lost;
  const left = days - used;
  const share = (n) => (days > 0 ? Math.round((price * n) / days) : 0);
  return { price, days, used, left, lost, lostAmount: share(lost), amount: share(left) };
}

const centreOf = (b) => (b && Number.isFinite(b.lat) && Number.isFinite(b.lng) ? { lat: b.lat, lng: b.lng } : null);

/** Do two booked areas share customers? The whole app overlaps everything; two circles overlap when their centres are closer than their radii added up. */
export function areasOverlap(a, b) {
  if (a.areaKm == null || b.areaKm == null) return true;
  const ca = centreOf(a);
  const cb = centreOf(b);
  if (!ca || !cb) return true; // a place we can't locate is treated as overlapping (the safe side)
  return distanceKm(ca, cb) <= a.areaKm + b.areaKm;
}

/**
 * Is there room? `existing` are the other bookings (the caller passes the ones that hold a place); `cap` is the most allowed running together
 * (null = no limit). For each day of the candidate, the bookings of the same type that cover that day and share customers must be fewer than `cap`.
 * Returns { ok: true } or { ok: false, fullOn: "YYYY-MM-DD" } (the first day that is full).
 */
export function hasRoom(candidate, existing, cap) {
  if (!Number.isInteger(cap) || cap < 1) return { ok: true };
  const near = existing.filter((e) => e.type === candidate.type && e.endsOn >= candidate.startsOn && e.startsOn <= candidate.endsOn && areasOverlap(candidate, e));
  for (let day = candidate.startsOn; day <= candidate.endsOn; day = addDays(day, 1)) {
    let n = 0;
    for (const e of near) if (e.startsOn <= day && e.endsOn >= day) n += 1;
    if (n >= cap) return { ok: false, fullOn: day };
  }
  return { ok: true };
}

/** "Mon, 5 Jan" style day for messages (India day). */
export const fmtDay = (day) => (dayKey(day) ? new Date(`${day}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : "");

/** The statuses an admin action may move a booking to, from where it is now. */
export const ACTIONS = {
  approve: { from: ["requested"], to: "approved" },
  paid: { from: ["requested", "approved"], to: "paid" },
  reject: { from: ["requested", "approved"], to: "rejected" },
  cancel: { from: ["requested", "approved", "paid"], to: "cancelled" },
};
