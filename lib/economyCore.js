// "Economy mode": when the month's hosting allowance is nearly used up, the Nearby Deals app asks the server less often, so the rating
// pages (which matter most) keep working until the month ends. Pure rules (no database), so tests and the browser can use them.

export const ECO_ON_PERCENT = 80; // automatic economy mode starts when this much of the month's allowance is used

/** { on, why }: why is "manual" (the admin forced it), "auto" (usage passed the line), or "" (off). */
export function economyState({ auto = false, manual = false, percent = 0 } = {}) {
  if (manual) return { on: true, why: "manual" };
  if (auto && Number(percent) >= ECO_ON_PERCENT) return { on: true, why: "auto" };
  return { on: false, why: "" };
}

/** How long the phone keeps what it knows before asking again (milliseconds), normal and in economy mode. */
export const FRESH = {
  page: { normal: 120_000, eco: 900_000 }, // an open page's shop list is trusted this long before a refresh is asked for
  back: { normal: 90_000, eco: 600_000 }, // coming back to the app after this long refreshes the list
  flags: { normal: 600_000, eco: 3_600_000 }, // the admin's switches
};
export const freshMs = (what, eco) => FRESH[what][eco ? "eco" : "normal"];

/**
 * How long the saved customer page (with the shop list inside it) is kept before it is rebuilt, in seconds. Every rebuild uses up part of the
 * hosting plan's monthly allowance of page saves, so it is long; a phone that gets a copy older than FRESH.page asks for the fresh list itself.
 * The two page files (app/nearby/page.jsx and app/nearby/l/[lang]/page.jsx) carry the same number, because Next.js wants it written there.
 */
export const PAGE_SECONDS = 1800;

/** The shared network-cache time of the shop list, in seconds (normal, economy). */
export const listCacheSeconds = (eco) => (eco ? { max: 120, shared: 300, swr: 300 } : { max: 20, shared: 120, swr: 120 });
/** The same for a search (never longer than a list: the app reckons with that when it judges what is gone, see LIST_LAG in components/NearbyApp.jsx). */
export const searchCacheSeconds = (eco) => (eco ? { max: 60, shared: 60, swr: 60 } : { max: 15, shared: 60, swr: 60 });
/** How long this server keeps an already-built answer (milliseconds). */
export const bodyMemoMs = (eco) => (eco ? 30_000 : 5_000);
