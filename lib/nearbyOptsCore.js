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
  newChips: "optNewChips", // customer app: Footwear, Bags and Jewellery category chips
  lightPage: "optLightPage", // customer app: the page carries only the first shops; the rest arrive right after
  voice: "optVoice", // customer app: a microphone in the search box (components/useVoice.js)
  suggest: "optSuggest", // customer app: suggestions while a search is typed (components/useSuggest.js)
  feed: "optFeed", // customer app: products two by two, scrolling down, in an order that learns on the phone (lib/feedCore.js)
};

/** What is saved → every switch as true/false. Both looks were one switch at first ("optNewLook"): it counts until each has been set on its own. */
export const readOpts = (d) => Object.fromEntries(Object.entries(OPT_KEYS).map(([k, field]) => [k, Boolean(d?.[field] ?? (k.startsWith("look") ? d?.optNewLook : false))]));

export const NO_OPTS = Object.freeze(Object.fromEntries(Object.keys(OPT_KEYS).map((k) => [k, false])));

/** Which of the lari-screen options one shop gets: the global switch OR that shop's own "new screen" switch (to try it on one vendor first). */
export function lariOpts(opts, newScreen = false) {
  const o = opts || NO_OPTS;
  const own = Boolean(newScreen);
  return { first: Boolean(o.lariFirst) || own, keepAll: Boolean(o.lariKeepAll) || own, cat: Boolean(o.lariCat) || own, loc: Boolean(o.lariLoc) || own };
}
