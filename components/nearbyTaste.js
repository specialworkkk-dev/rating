// The phone side of the products feed (lib/feedCore.js): what this customer looks at is remembered on this phone only, and a few
// anonymous codes are added to the day's totals (lib/insightsCore.js). All of it does nothing while the admin's switch is off.
import { queueEvent } from "@/components/nearbyBeacon";
import { emptyTaste, istDayNum, learn, loadTaste, markSeen, packTaste } from "@/lib/feedCore";
import { priceCode, timeCode } from "@/lib/insightsCore";

const ON_KEY = "nb_feed_on";
const KEY = "nb_taste";
const NOTED_KEY = "nb_noted";
const FIRST_KEY = "nb_first";
let on = null;
let mem = null; // when the phone blocks storage, kept for this visit only
let waiting = []; // products seen on screen, written together
let hooked = false;
let cleared = 0; // how many times "Clear my suggestions" was pressed while the app has been open
const PAID_KEY = "nb_paid";
const PAID_MS = 30 * 60_000;

/** The customer tapped a paid card or banner of this shop: what they do with that shop for the next half hour teaches nothing. */
export function markPaid(slug) {
  if (!slug) return;
  try {
    sessionStorage.setItem(PAID_KEY, JSON.stringify({ ...JSON.parse(sessionStorage.getItem(PAID_KEY) || "{}"), [slug]: Date.now() }));
  } catch {}
}
function paid(slug) {
  try {
    return Date.now() - (JSON.parse(sessionStorage.getItem(PAID_KEY) || "{}")[slug] || 0) < PAID_MS;
  } catch {
    return false;
  }
}

export const clearCount = () => cleared;

/** The page (or the list) says whether the feed is switched on; the phone keeps it for the pages that don't ask. */
export function setLearning(v) {
  on = v === true;
  try {
    if (on) localStorage.setItem(ON_KEY, "1");
    else localStorage.removeItem(ON_KEY);
  } catch {}
}
export function learningOn() {
  if (on != null) return on;
  try {
    return localStorage.getItem(ON_KEY) === "1";
  } catch {
    return false;
  }
}

export function readProfile() {
  let raw = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {}
  return raw == null && mem ? mem : loadTaste(raw);
}

function save(p) {
  let next = p;
  // A number of this phone's own, so that equal shops are not in the same order for everyone (never sent anywhere).
  if (!next.seed) next = { ...next, seed: (Math.random() * 0xffffffff) >>> 0 || 1 };
  mem = next;
  try {
    localStorage.setItem(KEY, packTaste(next));
    mem = null;
  } catch {}
}

/** One thing the customer did (see learn() in lib/feedCore.js). Never blocks or fails a tap. */
export function teach(action, about) {
  if (!learningOn() || (about?.slug && paid(about.slug))) return;
  try {
    const p = readProfile();
    const n = learn(p, action, about);
    if (n !== p) save(n);
  } catch {}
}

const flushSeen = () => {
  if (!waiting.length) return;
  const ids = waiting;
  waiting = [];
  try {
    save(ids.reduce((p, id) => markSeen(p, id), readProfile()));
  } catch {}
};

export function see(id) {
  if (!learningOn()) return;
  if (!hooked && typeof document !== "undefined") {
    hooked = true;
    document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && flushSeen());
    window.addEventListener("pagehide", flushSeen);
  }
  waiting.push(id);
  if (waiting.length >= 20) flushSeen();
}

/** Add one code to today's totals, once per phone per day. */
export function note(code) {
  if (!code || !learningOn()) return;
  try {
    const day = istDayNum();
    const s = JSON.parse(localStorage.getItem(NOTED_KEY) || "null");
    const codes = s?.day === day && Array.isArray(s.codes) ? s.codes : [];
    if (codes.includes(code)) return;
    localStorage.setItem(NOTED_KEY, JSON.stringify({ day, codes: [...codes, code] }));
    queueEvent(["n", code], { quiet: true });
  } catch {} // a phone that keeps nothing is left out of the totals rather than counted again and again
}

/** At the start of a visit: first day of this phone, or one that has been before. */
export function noteArrival() {
  if (!learningOn()) return;
  try {
    const today = istDayNum();
    const first = Number(localStorage.getItem(FIRST_KEY));
    if (!first) localStorage.setItem(FIRST_KEY, String(today));
    note(first && first < today ? "vis_ret" : "vis_new");
    note(timeCode());
  } catch {}
}

/** A product was opened. `from`: "feed" or anything else. */
export function noteOpened(deal, from) {
  note(from === "feed" ? "open_feed" : "open_else");
  if (deal.category) note(`cat_${deal.category}`);
  note(priceCode(deal.newPrice));
}

/** "Clear my suggestions": forget everything this phone has learnt. */
export function clearTaste() {
  mem = null;
  waiting = [];
  cleared++;
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem("nb_feed");
  } catch {}
}

export const freshProfile = () => emptyTaste(istDayNum());
