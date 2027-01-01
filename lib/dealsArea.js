// "Shops around you" for the Nearby Deals app: the rules that don't need a database. Pure, so tests and the browser can use it.
//
// The whole city's shops are too many to send to every phone, so the app asks for the shops around the customer. The world is cut
// into small squares ("cells", about 5 km each); every phone in one square asks for the same answer, so the server can keep one copy
// of it for everyone there. The customer's exact position never leaves the phone: only the square number does.
import { distanceKm, queryWords } from "./dealsCore.js";

export const CELL_DEG = 0.05; // about 5.5 km north-south, about 5 km east-west around Ahmedabad
export const AREA_SIZES = [150, 400]; // shops in an area answer; the second is the "Show more shops" step
export const GLOBAL_SIZE = 120; // the city-wide "best" list shown before the customer shares a position
export const SEARCH_SIZE = 100;
// How far (degrees) from the square's centre to look, widening until enough shops are found.
export const STEPS_WIDE = [0.1, 0.2, 0.4, 0.7, 1, 1.4, 2, 2.8, 4];
export const STEPS_CLOSE = [0.01, 0.025, 0.05]; // first, where the first box holds more than CROWDED shops
export const STEPS_FAR = [6, 9, 14, 22]; // only for words, which are looked for in the whole country
export const CROWDED = 3000;
export const FARTHEST = STEPS_WIDE[STEPS_WIDE.length - 1];
export const SEARCH_MIN_CHARS = 2;

const LAT_CELLS = Math.floor(180 / CELL_DEG);
const LNG_CELLS = Math.floor(360 / CELL_DEG);

/** The square a position is in: { cx, cy }, or null when it isn't a real position. */
export function cellOf(lat, lng) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { cx: Math.min(LNG_CELLS - 1, Math.floor((lng + 180) / CELL_DEG)), cy: Math.min(LAT_CELLS - 1, Math.floor((lat + 90) / CELL_DEG)) };
}

/** The middle of a square. */
export const cellCenter = ({ cx, cy }) => ({ lat: Math.round(((cy + 0.5) * CELL_DEG - 90) * 1e5) / 1e5, lng: Math.round(((cx + 0.5) * CELL_DEG - 180) * 1e5) / 1e5 });

/** "cx_cy" for addresses and cache names. */
export const cellKey = ({ cx, cy }) => `${cx}_${cy}`;

/** The square named in "cx_cy", or null (anything that isn't two whole numbers inside the map is refused). */
export function parseCell(v) {
  const m = /^(\d{1,5})_(\d{1,5})$/.exec(typeof v === "string" ? v : "");
  if (!m) return null;
  const cx = Number(m[1]);
  const cy = Number(m[2]);
  return cx < LNG_CELLS && cy < LAT_CELLS ? { cx, cy } : null;
}

export const CELL_REACH_KM = 4; // from a square's middle to its far corner is about 3.7 km

/**
 * Of the featured shops (see lib/boostFeatured.js), the ones a phone inside this square could be shown: the whole-city ones, and those whose
 * circle touches the square. A phone only needs these, so the answer for a square stays small however many shops have paid.
 */
export function featuredForCell(items, cell) {
  const c = cellCenter(cell);
  return (items || []).filter((f) => !f.area || distanceKm(c, f.area) <= f.area.km + CELL_REACH_KM);
}

/** Of the featured shops, the whole-city ones (the only ones that can be shown before the customer shares a position). */
export const featuredEverywhere = (items) => (items || []).filter((f) => !f.area);

/**
 * How far around the customer (km) a list that was cut at a number of shops surely has every shop. It holds the shops nearest to the square's
 * centre, so near the edge of the square that is less than the way to its farthest shop.
 */
export const sureKm = (shops, center, loc) => shops.reduce((m, s) => Math.max(m, distanceKm(center, s)), 0) - distanceKm(center, loc);

/** The nearest shops first. Each item needs lat and lng; the item's own distance (km, from `center`) is added as `_d` only for sorting. */
export function nearestFirst(items, center) {
  return items
    .map((x) => ({ x, d: distanceKm(center, x) }))
    .sort((a, b) => a.d - b.d || String(a.x.name || "").localeCompare(String(b.x.name || "")))
    .map((r) => r.x);
}

const names = new Intl.Collator();
/** The same order for items that carry their distance: { d, name, id }. */
export const byDistance = (a, b) => a.d - b.d || names.compare(String(a.name || ""), String(b.name || "")) || (a.id < b.id ? -1 : 1);

/** How far from the centre (km) the box of boxAround surely holds every shop: a little less than the way to its nearest side. */
export function trustedKm(center, deg) {
  const b = boxAround(center, deg);
  const rad = Math.PI / 180;
  const side = 6371 * Math.asin(Math.cos(center.lat * rad) * Math.sin(Math.min(90, b.lngMax - center.lng) * rad));
  return 0.99 * Math.min(6371 * deg * rad, side);
}
/** Which of the `count` boxes to look in next: when there is almost nothing here, a much wider one (but never past the last). */
export const nextStep = (i, count, shopsSoFar) => (shopsSoFar < 100 && i < count - 1 ? Math.min(count - 1, i + 3) : i + 1);
export const inBox = (b, p) => p.lat >= b.latMin && p.lat <= b.latMax && p.lng >= b.lngMin && p.lng <= b.lngMax;

/** The box (degrees) around a centre, for a database range query. Longitude degrees shrink away from the equator. */
export function boxAround(center, deg) {
  const lngDeg = deg / Math.max(0.2, Math.cos((center.lat * Math.PI) / 180));
  return { latMin: center.lat - deg, latMax: center.lat + deg, lngMin: center.lng - lngDeg, lngMax: center.lng + lngDeg };
}

const DOTTED = { क: "\u0958", ख: "\u0959", ग: "\u095a", ज: "\u095b", ड: "\u095c", ढ: "\u095d", फ: "\u095e", य: "\u095f" }; // the same letters with a dot, stored as one character
/** One word of a search as a pattern for the database (it may find a little more than the word: every word is checked again on each shop). A digit matches in any of the three scripts, a Hindi or Gujarati letter with or without its dot. */
const pattern = (word) =>
  word
    .slice(0, 40)
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\d/g, (n) => `[${n}${String.fromCharCode(0x0966 + Number(n), 0x0ae6 + Number(n))}]`)
    .replace(/'/g, "['\u2018\u2019\u02bc\u2032\u00b4`]") // the shop may have typed another apostrophe or hyphen
    .replace(/-/g, "[-\u2010-\u2015\u2212]")
    .replace(/[\u0901-\u0963\u0a81-\u0ae3]/g, (c) => (DOTTED[c] ? `(?:${c}\u093c?|${DOTTED[c]}\u093c?)` : `${c}${c < "\u0a80" ? "\u093c" : "\u0abc"}?`));

const longestFirst = (q) => [...new Set(queryWords(q))].sort((a, b) => b.length - a.length); // (words of one length stay as typed)

/** The most useful word of a search to ask the database for (the longest), as a pattern; words are all checked afterwards. */
export function searchWord(q) {
  const [w] = longestFirst(q);
  return w ? pattern(w) : null;
}

/** The other words worth asking for as well when the longest one is very common: up to three, in the scripts the pattern is sure about. */
export const otherWords = (q) =>
  longestFirst(q)
    .slice(1)
    .filter((w) => w.length >= 2 && /^[\x21-\x7e\u0900-\u097f\u0a80-\u0aff]+$/.test(w))
    .slice(0, 3)
    .map(pattern);

const whole = (p) => `(?<![\\p{L}\\p{M}])(?:${p})(?:e?s)?(?![\\p{L}\\p{M}])`;
/** One pattern for names that have the words of a search as words of their own, or their plurals, all together (for the database, which reads \p{L} as "any letter"). */
export function wholeWords(q) {
  const words = longestFirst(q).filter((w) => /^[\p{L}\p{M}]+$/u.test(w)).slice(0, 4); // (numbers are checked afterwards, like everything else)
  return words.length ? `^${words.map((w) => `(?=.*${whole(pattern(w))})`).join("")}` : searchWord(q);
}

/** A search worth sending to the server: two or more characters. */
export const searchable = (q) => Array.from(String(q || "").trim()).length >= SEARCH_MIN_CHARS;
