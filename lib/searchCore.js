// The customers' search worked out in the server's memory (lib/nearbySearch.js). Pure (no database), so tests can compare it with the search that
// asks the database (getNearbySearch in lib/deals.js): the customer must see the same shops in the same order. Which shops fit is exactly what
// the phone keeps (filterShops in lib/nearbyUi.js), so no place in the list goes to a shop that the phone would leave out.
//
// It works like the index at the back of a book: every word in the app once, each with the shops that have it. A search looks through the words
// (there are far fewer of them than products) and goes straight to those shops.
import { boxAround, byDistance, cellCenter, FARTHEST, inBox } from "./dealsArea.js";
import { distanceKm, queryWords, searchText } from "./dealsCore.js";
import { compareShops } from "./nearbyRank.js";
import { levelsOf, matchGroup } from "./searchRank.js";

const KEPT = 2000; // words and searches whose shops are remembered until the list is read again,
const KEPT_SHOPS = 2_000_000; // and how many shops all of them may hold together (a few bytes each)

const searchRow = (card) => ({
  card,
  id: String(card._id),
  name: card.name,
  nameText: searchText(card.name),
  own: searchText([card.name, card.area, card.address].filter(Boolean).join(" ")),
  names: card.deals.map((d) => searchText(d.name)),
  pos: 0, // its place in a search without a position: the best shops first
});

/** Cards (as lib/deals.js makes them, without a distance) become ready to be searched: `add` each, then `done`. */
export function searchIndex() {
  const rows = [];
  const shopsOf = new Map(); // word -> the rows that have it, in the order they were added
  return {
    add(card) {
      const row = searchRow(card);
      const at = rows.push(row) - 1;
      for (const text of [row.own, ...row.names])
        for (const w of text.split(/\s+/)) {
          if (!w) continue;
          const list = shopsOf.get(w);
          if (!list) shopsOf.set(w, [at]);
          else if (list[list.length - 1] !== at) list.push(at);
        }
    },
    done() {
      const best = [...rows].sort((a, b) => compareShops(a.card, b.card));
      best.forEach((r, i) => (r.pos = i));
      const words = [...shopsOf.keys()];
      const starts = new Uint32Array(words.length); // where each word begins in `all`
      let n = 1;
      words.forEach((w, i) => {
        starts[i] = n;
        n += w.length + 1;
      });
      return { rows, best, lists: [...shopsOf.values()], all: `\n${words.join("\n")}\n`, starts, byWord: memory(), bySearch: memory() };
    },
  };
}

/** Remembers what was worked out, `n` shops each; the oldest go when there are too many. */
function memory() {
  const map = new Map();
  let held = 0;
  return {
    get: (key) => map.get(key)?.value,
    set(key, value, n) {
      map.set(key, { value, n });
      held += n;
      while (map.size > 1 && (map.size > KEPT || held > KEPT_SHOPS)) {
        const [oldest, x] = map.entries().next().value;
        map.delete(oldest);
        held -= x.n;
      }
      return value;
    },
  };
}

/** The rows with `w` anywhere in one of their words: a sorted list of numbers. */
function rowsWith(ix, w) {
  const kept = ix.byWord.get(w);
  if (kept) return kept;
  const has = new Uint8Array(ix.rows.length);
  const { all, starts, lists } = ix;
  for (let i = all.indexOf(w); i >= 0; ) {
    let lo = 0; // the last word that begins at or before i
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= i) lo = mid;
      else hi = mid - 1;
    }
    for (const at of lists[lo]) has[at] = 1;
    i = lo + 1 < starts.length ? all.indexOf(w, starts[lo + 1]) : -1; // on to the next word
  }
  let n = 0;
  for (const x of has) n += x;
  const out = new Uint32Array(n);
  for (let at = 0, k = 0; at < has.length; at++) if (has[at]) out[k++] = at;
  return ix.byWord.set(w, out, n);
}

/** The shops that have all the words and a product of this type and price: { at: [row numbers], level: [how well each matches] }. */
function matches(ix, words, category, under) {
  const key = `${[...new Set(words)].join(" ")}|${category}|${under ?? ""}`;
  const kept = ix.bySearch.get(key);
  if (kept) return kept;
  const fits = (d) => (!category || d.category === category) && (under == null || (d.newPrice != null && d.newPrice <= under));
  const narrow = Boolean(category) || under != null;
  let at = null;
  for (const list of words.map((w) => rowsWith(ix, w)).sort((a, b) => a.length - b.length)) {
    if (!at) at = list;
    else {
      const set = new Set(at);
      at = list.filter((x) => set.has(x));
    }
    if (!at.length) break;
  }
  const found = [];
  const levels = [];
  const count = at ? at.length : ix.rows.length;
  for (let k = 0; k < count; k++) {
    const i = at ? at[k] : k;
    const r = ix.rows[i];
    let names = r.names;
    if (narrow || words.length > 1) {
      // the products the phone will show of this shop (filterShops in lib/nearbyUi.js)
      const rest = words.filter((w) => !r.own.includes(w)); // what the products must have; the shop's own text has the others
      const all = (name) => rest.every((w) => name.includes(w));
      const has = !rest.length || r.names.some(all) ? all : (name) => rest.some((w) => name.includes(w)); // no product has them all: each with one of them counts
      names = r.names.filter((name, j) => has(name) && fits(r.card.deals[j]));
      if (!names.length && narrow) continue;
    }
    found.push(i);
    levels.push(words.length ? levelsOf(words, { name: r.nameText, own: r.own, names }).shop : 0);
  }
  return ix.bySearch.set(key, { at: Uint32Array.from(found), level: Uint8Array.from(levels) }, found.length);
}

/** The first `n` by group `g`, then distance `d`, then `tie`. Very many shops can match: only those that can be among the first are put in order. */
function first(list, n, tie) {
  const order = (a, b) => a.g - b.g || a.d - b.d || tie(a, b);
  if (list.length <= n) return list.sort(order);
  const rank = (x) => x.g * 1e6 + x.d; // (a distance is at most 20,000 km, and a place in the list far under a million)
  const last = Float64Array.from(list, rank).sort()[n - 1];
  return list.filter((x) => rank(x) <= last).sort(order).slice(0, n);
}

/**
 * The first `n` shops that have all the words (in the shop's own text or any of its products) and a product of this type and price: the better
 * match first (lib/searchRank.js), and among equals, with a square, the nearest to its centre (a type or price alone looks around it, words look
 * everywhere), otherwise the best shops.
 */
export function searchRows(ix, { q = "", category = "", under = null, cell = null, n = 100 }) {
  const words = q ? queryWords(q) : [];
  const hits = matches(ix, words, category, under);
  if (!cell) return first(Array.from(hits.at, (i, k) => ({ r: ix.rows[i], g: hits.level[k], d: ix.rows[i].pos })), n, () => 0).map((x) => x.r.card);
  const center = cellCenter(cell);
  const box = words.length ? null : boxAround(center, FARTHEST);
  const found = [];
  for (let k = 0; k < hits.at.length; k++) {
    const r = ix.rows[hits.at[k]];
    if (box && !inBox(box, r.card)) continue;
    const d = distanceKm(center, r.card);
    found.push({ card: r.card, id: r.id, name: r.name, d, g: matchGroup(hits.level[k], d) });
  }
  return first(found, n, byDistance).map((x) => ({ ...x.card, distanceKm: Math.round(x.d * 100) / 100 }));
}
