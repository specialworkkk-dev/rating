// What customers do in the app, as daily totals: a fixed list of codes, each phone adding each code at most once a day.
// No id, no free text, no position: a code is all that is sent. Pure, so tests, the server and the browser can use it.
import { DEAL_CATEGORY_IDS } from "./dealsCore.js";

export const CODES = [
  "vis_new", "vis_ret", // a phone's first day, or one that has been before
  "dep10", "dep30", "dep60", // how far down the feed
  "open_feed", "open_else", // a product was opened, from the feed or elsewhere
  "go_feed", "go_else", // directions or a call, after opening from the feed or elsewhere
  "act_save", "act_share",
  "pr_lt50", "pr_50", "pr_200", "pr_1000", // price of a product opened
  "t_am", "t_noon", "t_eve", "t_night", // time of day
  "loc_on", // shared their position
  "app_open", "inst_ask", "inst_done", // opened from the installed app; was asked to install it; installed it
  "search_none", // a search found nothing (the words are not sent)
  ...DEAL_CATEGORY_IDS.map((c) => `cat_${c}`), // the kind of a product opened
];
const KNOWN = new Set(CODES);
export const isCode = (v) => typeof v === "string" && KNOWN.has(v);

export const priceCode = (rupees) => (!Number.isFinite(rupees) ? null : rupees < 50 ? "pr_lt50" : rupees < 200 ? "pr_50" : rupees < 1000 ? "pr_200" : "pr_1000");

/** Time of day in India. */
export function timeCode(now = Date.now()) {
  const h = new Date(new Date(now).getTime() + 5.5 * 3_600_000).getUTCHours();
  return h >= 5 && h < 11 ? "t_am" : h >= 11 && h < 16 ? "t_noon" : h >= 16 && h < 21 ? "t_eve" : "t_night";
}

export const KEEP_DAYS = 400;
export const MIN_SHOWN = 10; // smaller totals say nothing: shown as "under 10"
export const MIN_BASE = 100; // no percentage until there are this many

/** Add up the daily documents: { code: total }. */
export function sumCounts(rows) {
  const out = Object.fromEntries(CODES.map((c) => [c, 0]));
  for (const r of rows || []) for (const [k, v] of Object.entries(r.n || {})) if (KNOWN.has(k) && Number.isFinite(v)) out[k] += v;
  return out;
}

export const shownCount = (n) => (n === 0 ? "0" : n < MIN_SHOWN ? "under 10" : n.toLocaleString("en-IN"));
export const shownShare = (n, base) => (base >= MIN_BASE && n >= MIN_SHOWN ? `${Math.round((100 * n) / base)}%` : "");
