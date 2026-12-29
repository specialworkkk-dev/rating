// "Shops around you" for the Nearby Deals app: the rules that don't need a database. Pure, so tests and the browser can use it.
//
// The whole city's shops are too many to send to every phone, so the app asks for the shops around the customer. The world is cut
// into small squares ("cells", about 5 km each); every phone in one square asks for the same answer, so the server can keep one copy
// of it for everyone there. The customer's exact position never leaves the phone: only the square number does.
import { distanceKm, searchText } from "./dealsCore.js";

export const CELL_DEG = 0.05; // about 5.5 km north-south, about 5 km east-west around Ahmedabad
export const AREA_SIZES = [150, 400]; // shops in an area answer; the second is the "Show more shops" step
export const GLOBAL_SIZE = 120; // the city-wide "best" list shown before the customer shares a position
export const SEARCH_SIZE = 100;
export const BOX_STEPS = [0.1, 0.3, 1, 4]; // how far (degrees) from the square's centre to look, widening until enough shops are found
export const MAX_CANDIDATES = 1500;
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

/** The nearest shops first. Each item needs lat and lng; the item's own distance (km, from `center`) is added as `_d` only for sorting. */
export function nearestFirst(items, center) {
  return items
    .map((x) => ({ x, d: distanceKm(center, x) }))
    .sort((a, b) => a.d - b.d || String(a.x.name || "").localeCompare(String(b.x.name || "")))
    .map((r) => r.x);
}

/** The box (degrees) around a centre, for a database range query. Longitude degrees shrink away from the equator. */
export function boxAround(center, deg) {
  const lngDeg = deg / Math.max(0.2, Math.cos((center.lat * Math.PI) / 180));
  return { latMin: center.lat - deg, latMax: center.lat + deg, lngMin: center.lng - lngDeg, lngMax: center.lng + lngDeg };
}

const DOTTED = { क: "\u0958", ख: "\u0959", ग: "\u095a", ज: "\u095b", ड: "\u095c", ढ: "\u095d", फ: "\u095e", य: "\u095f" }; // the same letters with a dot, stored as one character
/** The most useful word of a search to ask the database for (the longest), escaped for a pattern; words are all checked afterwards. A digit matches in any of the three scripts, a Hindi letter with or without its dot. */
export function searchWord(q) {
  const words = searchText(q).split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const w = words.reduce((a, b) => (b.length > a.length ? b : a));
  return w
    .slice(0, 40)
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\d/g, (n) => `[${n}${String.fromCharCode(0x0966 + Number(n), 0x0ae6 + Number(n))}]`)
    .replace(/[\u0915-\u0939\u0a95-\u0ab9]/g, (c) => (DOTTED[c] ? `(?:${c}\u093c?|${DOTTED[c]})` : c));
}

/** A search worth sending to the server: two or more characters. */
export const searchable = (q) => Array.from(String(q || "").trim()).length >= SEARCH_MIN_CHARS;
