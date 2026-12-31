// The areas on the admin's Trending page (Bopal, Iskon, Satellite). Built on lib/areaCore.js (what the owner typed as the shop's area), and here
// the pins on the map help too: "Bopal", "બોપલ" and "Bopal gam" are one area when their shops are also close together, so "Ramnagar" and
// "Rajnagar" in two corners of the city stay two. Pure (no database), so tests can use it.
import { common, places } from "./areaCore.js";
import { distanceKm } from "./dealsCore.js";
import { oneOff, sound } from "./productNameCore.js";

export const NO_AREA = "none";
const CLOSE_KM = 3;
const HEAD = /^(?:near|nr|opp|opposite|behind|beside|old|juna)\.?\s+/iu;
const TAIL = /[\s,.-]+(?:cross\s*roads?|char\s*rasta|chaar\s*rasta|road|rd|area|circle|chokdi|temple|mandir|gam|gaam|village|society|ચાર રસ્તા|રોડ|ગામ|વિસ્તાર|સર્કલ|रोड|गाँव)\.?$/iu;
/** The name itself, as it sounds: "Near Iskcon cross roads" -> "iskkon". */
function core(place) {
  let s = place.replace(HEAD, "");
  for (let i = 0; i < 2; i++) {
    const t = s.replace(TAIL, "");
    if (Array.from(t).length >= 4) s = t;
  }
  return sound(s.replace(/\s+/g, ""));
}
const digits = (s) => s.replace(/\D/g, "");
const middle = (list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)];

/**
 * shops: [{ id, area (as typed), lat, lng }] -> { of: Map(id -> { key, label }), list: [{ key, label, shops }] } (most shops first).
 * Shops without an area get the key NO_AREA.
 */
export function regionsOf(shops) {
  const where = places(shops.map((s) => s.area));
  const by = new Map();
  shops.forEach((s, i) => {
    const { place, city } = where[i];
    const name = core(place);
    const town = sound(city.replace(/\s+/g, ""));
    const key = name ? `${name}|${town}` : NO_AREA;
    const g = by.get(key) || by.set(key, { key, name, town, ids: [], labels: [], lats: [], lngs: [] }).get(key);
    g.ids.push(s.id);
    if (place) g.labels.push(place, ...(city ? [place] : [])); // (who wrote the town too wrote with more care: when equal, that spelling is shown)
    if (Number.isFinite(s.lat) && Number.isFinite(s.lng)) g.lats.push(s.lat), g.lngs.push(s.lng);
  });
  const all = [...by.values()].sort((a, b) => b.ids.length - a.ids.length || (a.key < b.key ? -1 : 1));
  for (const g of all) g.at = g.lats.length ? { lat: middle(g.lats), lng: middle(g.lngs) } : null;
  const kept = [];
  const letter = new Map(); // only names that begin alike are compared
  for (const g of all) {
    const same = letter.get(g.name[0]) || letter.set(g.name[0], []).get(g.name[0]);
    const twin =
      g.key !== NO_AREA &&
      same.find((k) => {
        if (digits(k.name) !== digits(g.name)) return false; // Sector 21 and Sector 22
        if (k.at && g.at) return distanceKm(k.at, g.at) <= CLOSE_KM && (k.name === g.name || (Math.min(k.name.length, g.name.length) >= 5 && oneOff(k.name, g.name)));
        return k.name === g.name && (k.town === g.town || !k.town || !g.town);
      });
    if (twin) {
      twin.ids.push(...g.ids);
      twin.labels.push(...g.labels);
    } else {
      kept.push(g);
      if (g.key !== NO_AREA) same.push(g);
    }
  }
  // Two places with one name in two towns: the town is written too.
  const names = new Map();
  for (const g of kept) names.set(g.name, (names.get(g.name) || 0) + 1);
  const of = new Map();
  const list = kept.map((g) => {
    const town = names.get(g.name) > 1 ? common(where.filter((w) => core(w.place) === g.name && sound(w.city.replace(/\s+/g, "")) === g.town).map((w) => w.city)) : "";
    const label = g.key === NO_AREA ? "No area written" : [common(g.labels), town].filter(Boolean).join(", ");
    for (const id of g.ids) of.set(id, { key: g.key, label });
    return { key: g.key, label, shops: g.ids.length };
  });
  return { of, list: list.sort((a, b) => Number(a.key === NO_AREA) - Number(b.key === NO_AREA) || b.shops - a.shops || a.label.localeCompare(b.label)) };
}
