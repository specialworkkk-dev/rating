// The customers' search worked out in the server's memory (lib/nearbySearch.js). Pure (no database), so tests can compare it with the search that
// asks the database (getNearbySearch in lib/deals.js): the customer must see the same shops in the same order. Which shops fit is exactly what
// the phone keeps (filterShops in lib/nearbyUi.js), so no place in the list goes to a shop that the phone would leave out.
import { boxAround, byDistance, cellCenter, FARTHEST, inBox, nearestFirst } from "./dealsArea.js";
import { distanceKm, queryWords, searchText } from "./dealsCore.js";
import { compareShops } from "./nearbyRank.js";

/** One shop ready to be searched. `card`: as lib/deals.js makes it, without a distance. */
export const searchRow = (card) => ({
  card,
  id: String(card._id),
  name: card.name,
  own: searchText([card.name, card.area, card.address].filter(Boolean).join(" ")),
  names: card.deals.map((d) => searchText(d.name)),
  hay: searchText([card.name, card.area, card.address, ...card.deals.map((d) => d.name)].filter(Boolean).join(" ")),
});

/** The rows in the order of a search without a place: the best shops first. */
export const inOrder = (rows) => rows.sort((a, b) => compareShops(a.card, b.card));

/**
 * The first `n` shops that have all the words (in the shop's own text or any of its products) and a product of this type and price. With a square:
 * nearest to its centre first (a type or price alone looks around it, words look everywhere); otherwise in the rows' own order.
 */
export function searchRows(rows, { q = "", category = "", under = null, cell = null, n = 100 }) {
  const words = q ? queryWords(q) : [];
  const fits = (d) => (!category || d.category === category) && (under == null || (d.newPrice != null && d.newPrice <= under));
  const narrow = Boolean(category) || under != null;
  const hit = (r) => {
    for (const w of words) if (!r.hay.includes(w)) return false;
    if (!narrow) return true;
    const rest = words.filter((w) => !r.own.includes(w)); // what the products must have; the shop's own text has the others
    if (!rest.length) return r.card.deals.some(fits);
    const all = (name) => rest.every((w) => name.includes(w));
    const has = r.names.some(all) ? all : (name) => rest.some((w) => name.includes(w)); // no product has them all: each with one of them counts
    return r.names.some((name, i) => has(name) && fits(r.card.deals[i]));
  };
  if (!cell) {
    const out = [];
    for (const r of rows) if (hit(r) && out.push(r.card) >= n) break;
    return out;
  }
  const center = cellCenter(cell);
  const box = words.length ? null : boxAround(center, FARTHEST);
  const found = [];
  for (const r of rows) if ((!box || inBox(box, r.card)) && hit(r)) found.push({ card: r.card, id: r.id, name: r.name, d: distanceKm(center, r.card) });
  const first = found.sort(byDistance).slice(0, n).map((x) => ({ ...x.card, distanceKm: Math.round(x.d * 100) / 100 }));
  return nearestFirst(first, center);
}
