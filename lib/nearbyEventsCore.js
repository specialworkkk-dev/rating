// What the Nearby Deals app tells the server about a visit, packed into one request ("beacon") instead of one request per count.
// Pure rules (no database), so tests and the server share them. Each event is a short array:
//   ["v"]               the app was opened today
//   ["t", slug, kind]   a shop tap: open | directions | call
//   ["r", id, kind]     a product reaction: like | unlike | share | click | directions
//   ["a", id, kind]     a banner count: view | click
//   ["n", code]         one of a fixed list of things done today, added to the day's totals (lib/insightsCore.js)
import { AD_ID_RE, AD_KINDS } from "./adsCore.js";
import { DEAL_KINDS } from "./dealsCore.js";
import { REACT_KINDS } from "./dealReactionsCore.js";
import { isCode } from "./insightsCore.js";
import { SLUG_RE } from "./shopInput.js";

export const MAX_EVENTS = 20; // one request carries at most this many counts; the rest are dropped
export const DEVICE_RE = /^[A-Za-z0-9_-]{16,40}$/;
export const REACT_ID_RE = /^[a-f0-9]{24}$/i;

/** One event, or null when it is not valid (invalid ones are skipped, never an error). */
export function cleanEvent(e) {
  if (!Array.isArray(e) || typeof e[0] !== "string") return null;
  const [t, a, kind] = e;
  if (t === "v") return ["v"];
  if (t === "n") return isCode(a) ? ["n", a] : null;
  if (t === "t") return typeof a === "string" && a.length <= 60 && SLUG_RE.test(a.toLowerCase()) && DEAL_KINDS.includes(kind) ? ["t", a, kind] : null;
  if (t === "r") return typeof a === "string" && REACT_ID_RE.test(a) && REACT_KINDS.includes(kind) ? ["r", a.toLowerCase(), kind] : null; // one spelling per product: the once-a-day records carry it
  if (t === "a") return typeof a === "string" && AD_ID_RE.test(a) && AD_KINDS.includes(kind) ? ["a", a, kind] : null;
  return null;
}

/** { d, events } from a request body: the phone's random id (or null) and up to MAX_EVENTS valid, different events. */
export function parseBeacon(body) {
  const d = typeof body?.d === "string" && DEVICE_RE.test(body.d) ? body.d : null;
  const raw = Array.isArray(body?.e) ? body.e.slice(0, MAX_EVENTS) : [];
  const seen = new Set();
  const events = [];
  for (const r of raw) {
    const e = cleanEvent(r);
    if (!e) continue;
    const key = e.join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    events.push(e);
  }
  return { d, events };
}
