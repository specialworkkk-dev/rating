// The new, optional parts of the lari wala screen and the customer app. Every one is OFF until the admin switches it on (Admin → Deals).
// Pure (no database), so tests and the browser can use it.

/** The global switches, with the AppSetting field each one is stored in. */
export const OPT_KEYS = {
  lookCustomer: "optLookCustomer", // the new screens of the customer app (components/look); off = the old ones, untouched
  lookLari: "optLookLari", // the same for the lari owner app
  lariFirst: "optLariFirst", // lari screen: Add product + Your products first, the setup cards folded below
  lariKeepAll: "optLariKeepAll", // lari screen: one "Keep all for tomorrow" button
  lariCat: "optLariCat", // lari screen: the shop's default category pre-selected, and a suggestion from the product name
  lariLoc: "optLariLoc", // lari screen: step-by-step help when the phone refuses its location, and "Ask us to set it"
  lariHere: "optLariHere", // lari screen: "I am here today", and customers see "Location updated today, 9:10 AM"
  soldOut: "optSoldOut", // lari screen: "Sold out today" on each product, and customers see it marked until the day ends
  lariVoice: "optLariVoice", // lari screen: a product added by speaking: "tomato 1 kilo 30 rupees" fills the boxes (lib/spokenProduct.js)
  newChips: "optNewChips", // customer app: Footwear, Bags and Jewellery category chips
  lightPage: "optLightPage", // customer app: the page carries only the first shops; the rest arrive right after
  voice: "optVoice", // customer app: a microphone in the search box (components/useVoice.js)
  suggest: "optSuggest", // customer app: suggestions while a search is typed (components/useSuggest.js)
  openNow: "optOpenNow", // customer app: an "Open now" button over the list (lib/nearbyUi.js)
  report: "optReport", // customer app: "Something is wrong" on a product and a shop (components/ReportProblem.jsx, Admin → Deals → Customer reports)
  feed: "optFeed", // customer app: products two by two, scrolling down, in an order that learns on the phone (lib/feedCore.js)
};

/** What is saved → every switch as true/false. Both looks were one switch at first ("optNewLook"): it counts until each has been set on its own. */
export const readOpts = (d) => Object.fromEntries(Object.entries(OPT_KEYS).map(([k, field]) => [k, Boolean(d?.[field] ?? (k.startsWith("look") ? d?.optNewLook : false))]));

export const NO_OPTS = Object.freeze(Object.fromEntries(Object.keys(OPT_KEYS).map((k) => [k, false])));

/**
 * Which of the lari-screen options one shop gets: the global switch OR that shop's own "new screen" switch (to try it on one vendor first).
 * "I am here today" and "Sold out today" are for all or none: customers see them too, so they are never on for one shop only.
 * Adding by speaking has only the global switch as well: a shop that is trying the "new screen" does not get it by surprise.
 */
export function lariOpts(opts, newScreen = false) {
  const o = opts || NO_OPTS;
  const own = Boolean(newScreen);
  return { first: Boolean(o.lariFirst) || own, keepAll: Boolean(o.lariKeepAll) || own, cat: Boolean(o.lariCat) || own, loc: Boolean(o.lariLoc) || own, here: Boolean(o.lariHere), sold: Boolean(o.soldOut), voice: Boolean(o.lariVoice) };
}

/**
 * The switches' last change, as the end of an address ("o=<time>"; nothing when they were never changed). The network keeps answers by their
 * address, so after a change every phone that knows of it asks at a new one, and can't be given an answer made before.
 */
export const optsParam = (at, first = "?") => (Number(at) > 0 ? `${first}o=${Number(at)}` : "");
/** The same, read back from an address: a time, or 0. */
export const optsAsked = (sp) => (/^\d{1,15}$/.test(sp.get("o") || "") ? Number(sp.get("o")) : 0);
/** Whether an answer's switches may be used by an app that knows of a change at `known` (an answer without a time comes from before there was one). */
export const notOlder = (at, known) => !Number.isFinite(at) || at >= known;
