// How well a product or a shop answers a search. Pure: the server (which shops are sent) and the phone (the order on the screen) use the same rule,
// so they cannot disagree. Nothing is left out by it: a weaker match only comes later.
import { queryWords, searchText } from "./dealsCore.js";

/** The levels: 0 a product has every word, 1 a product has words that begin so ("milk": "milkshake"), 2 the shop's own name or place has them (or they are spread over its products), 3 only letters inside a word ("tea": "steak"). */
export const INSIDE = 3;
/** Shops this near come before those farther away, however well they match: nobody goes 300 km for a better word. */
export const NEAR_KM = 25;

/** 1 a letter, 2 a digit, 0 anything else. Between a digit and a letter a word ends as well: "500ml" is "500" and "ml". */
const kind = (c) => {
  if (c === undefined || c === " ") return 0;
  if (c >= "a" && c <= "z") return 1;
  return /[\p{L}\p{M}]/u.test(c) ? 1 : /\p{N}/u.test(c) ? 2 : 0;
};
const joined = (a, b) => kind(a) !== 0 && kind(a) === kind(b);
const PLURAL = /^e?s(?![\p{L}\p{M}])/u;
const ABSENT = 9;

/** How `w` is in the text (both as searchText gives them): 0 a whole word (or its plural), 1 the beginning of one, 3 inside one, 9 not at all. */
export function wordFit(text, w) {
  let best = ABSENT;
  for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) {
    if (i > 0 && joined(w[0], text[i - 1])) {
      if (best > INSIDE) best = INSIDE;
      continue;
    }
    const end = i + w.length;
    if (!joined(w[w.length - 1], text[end]) || PLURAL.test(text.slice(end, end + 3))) return 0;
    best = 1;
  }
  return best;
}

const worst = (words, fit) => {
  let out = 0;
  for (const w of words) {
    const f = fit(w);
    if (f > out) out = f;
    if (out === ABSENT) break;
  }
  return out;
};
/** Words that are the shop's own, or only together with it, never count as more than level 2. */
const notProduct = (f) => (f <= 1 ? 2 : f);

/** The level of each product and of the shop: { shop, deals: [level] }. `name`, `own` (name, area and address) and `names` (its products) as searchText gives them. */
export function levelsOf(words, { name, own, names }) {
  const ofOwn = new Map(words.map((w) => [w, wordFit(own, w)]));
  // Two or more words that are all in the shop's name: that shop was asked for, nothing fits better.
  const asked = words.length > 1 && worst(words, (w) => wordFit(name, w)) === 0;
  const byOwn = asked ? 0 : notProduct(worst(words, (w) => ofOwn.get(w)));
  const deals = names.map((n) => {
    const all = worst(words, (w) => wordFit(n, w));
    return Math.min(byOwn, all !== ABSENT ? all : notProduct(worst(words, (w) => Math.min(ofOwn.get(w), wordFit(n, w)))));
  });
  let shop = byOwn;
  for (const d of deals) if (d < shop) shop = d;
  if (shop !== ABSENT) return { shop, deals: deals.map((d) => (d === ABSENT ? INSIDE : d)) };
  // The words are spread over several products ("tomato onion").
  const spread = words.every((w) => ofOwn.get(w) <= 1 || names.some((n) => wordFit(n, w) <= 1)) ? 2 : INSIDE;
  return { shop: spread, deals: names.map(() => spread) };
}

/** The same for a card as customers have it. `q`: the words as typed. */
export const cardLevels = (q, card) => levelsOf(queryWords(q), { name: searchText(card.name), own: searchText([card.name, card.area, card.address].filter(Boolean).join(" ")), names: card.deals.map((d) => searchText(d.name)) });

/** What comes first: near shops, then the better match. (`km` unknown counts as near.) */
export const matchGroup = (level, km) => (km != null && km > NEAR_KM ? 10 : 0) + level;
