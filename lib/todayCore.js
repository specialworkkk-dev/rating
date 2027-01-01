// What a lari owner says about today: "I am here today" and "Sold out today". Both are about one India day and end by themselves at midnight,
// wherever the page or list was kept. Pure, so tests, the server and the browser use the same rule.
import { istToday } from "./dealsCore.js";

/** Marked sold out, and it is still that day. */
export const soldToday = (d, now = new Date()) => Boolean(d?.soldOn) && d.soldOn === istToday(now);

/** The same products, those sold out today after the others. Nothing is left out. */
export const soldLast = (deals, now = new Date()) => (deals.some((d) => soldToday(d, now)) ? [...deals.filter((d) => !soldToday(d, now)), ...deals.filter((d) => soldToday(d, now))] : deals);

/** The owner tapped "I am here today", and it is still that day. */
export const hereToday = (at, now = new Date()) => {
  const t = at ? new Date(at).getTime() : NaN;
  return Number.isFinite(t) && istToday(new Date(t)) === istToday(now);
};

/** From this far on, the area name and the address written for the last place may be wrong for this one. */
export const MOVED_KM = 0.3;
