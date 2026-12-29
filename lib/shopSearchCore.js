// The admin's shop search boxes (Share, Ads, Boost, Same building): which text of a shop is searched, the same in the browser (when it holds every
// shop already) and on the server. Pure (no database), so tests can use it.

export const SEARCH_MAX = 80; // letters of a search word

/** Each screen: who may use it, how many shops it gets at once, and the fields that are searched as one text ("sharma satellite" finds Sharma in Satellite). */
export const SCREENS = {
  share: { perm: "deals", rows: 50, text: ["name", "area"] },
  ads: { perm: "deals", rows: 50, text: ["name", "area"] },
  building: { perm: "deals", rows: 300, text: ["name", "area"] },
  pin: { perm: "deals", rows: 50, text: ["name", "area"] }, // "copy the pin of a shop that is already right"
  boost: { perm: "deals_billing", rows: 80, text: ["name", "slug", "area"] },
};

export const cleanWord = (q) => String(q || "").trim().slice(0, SEARCH_MAX);

/** The rows (as the screen got them) that fit the typed text. */
export function searchRows(screen, rows, q) {
  const w = cleanWord(q).toLowerCase();
  return w ? rows.filter((r) => SCREENS[screen].text.map((k) => r[k] || "").join(" ").toLowerCase().includes(w)) : rows;
}

/** Boost: shops that have it on first, then by name. */
export const boostOrder = (a, b) => Number(Boolean(b.boostOn)) - Number(Boolean(a.boostOn)) || a.name.localeCompare(b.name);
