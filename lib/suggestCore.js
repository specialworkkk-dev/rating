// What the customer app offers while a search is being typed (components/useSuggest.js). Pure, so tests can use it.
// Only names that are in the lists the phone already has: nothing is asked from the server for it, and every suggestion finds something.
import { queryWords, searchText } from "./dealsCore.js";
import { wordFit } from "./searchRank.js";

export const SUGGEST_MAX = 5;
const WORDS_MAX = 5;

// A size or an amount at the start or the end of a name: "1 kg", "500g", "(2 pieces)", "pack of 4", "- 1 L". Only real units: "7 Up" and "Cold 7up" stay whole.
const UNIT = "(?:kgs?|g|gms?|grams?|ml|l|ltrs?|lit(?:er|re)s?|pcs?|pieces?|packs?|packets?|dozens?|sets?|किलो|ग्राम|लीटर|दर्जन|पीस|पैकेट|કિલો|ગ્રામ|લિટર|ડઝન|પીસ|પેકેટ)";
const SIZE = new RegExp(`^(?:[\\p{N}.,/x×*+%₹-]+${UNIT}?|${UNIT}|of|का|की|નું|ની|[^\\p{L}\\p{N}]+)$`, "iu");
const AMOUNT = new RegExp(`^(?:[\\p{N}.,/]+${UNIT}\\s+|[\\p{N}.,/]+\\s+${UNIT}\\s+)(?:of\\s+)?`, "iu");

/** A product's name without its size: "Fresh tomatoes 1 kg" -> "Fresh tomatoes". The words stay as the shop typed them. */
export function plainName(name) {
  const whole = String(name || "").replace(/\s+/g, " ").trim();
  let w = whole.replace(AMOUNT, "").replace(/\([^)]*\)|\[[^\]]*\]/g, " ").split(/\s+/).filter(Boolean);
  while (w.length && SIZE.test(w[w.length - 1])) w.pop();
  w = w.slice(0, WORDS_MAX);
  const out = w.join(" ").replace(/^[\s,;:.\-–]+|[\s,;:\-–]+$/g, "");
  return Array.from(out).length >= 2 ? out : whole;
}

/** Everything that can be offered from these shops: [{ text, kind: "product" | "shop" | "area", s: as searched, n: how many shops }]. Only products of this type and price, and shops that have one. */
export function suggestable(shops, { category = "", under = null } = {}) {
  const by = new Map();
  const seen = new Set();
  const add = (kind, text, slug) => {
    const s = searchText(text);
    if (!s || text.length > 60) return;
    const had = by.get(s);
    if (!had) by.set(s, { text, kind, s, n: 1, last: slug });
    else if (had.last !== slug) {
      had.n++;
      had.last = slug;
    }
  };
  for (const shop of shops || []) {
    if (seen.has(shop.slug)) continue;
    seen.add(shop.slug);
    const deals = shop.deals.filter((d) => (!category || d.category === category) && (under == null || (d.newPrice != null && d.newPrice <= under)));
    if (!deals.length) continue;
    for (const d of deals) add("product", plainName(d.name), shop.slug);
    add("shop", String(shop.name || "").trim(), shop.slug);
    if (shop.area) add("area", String(shop.area).trim(), shop.slug);
  }
  return [...by.values()];
}

/** The best few for what is typed so far: products first, then at most two shops and one area. Every typed word must begin a word of it. */
export function suggest(list, q, max = SUGGEST_MAX) {
  const typed = searchText(q).replace(/\s+/g, " ").trim();
  if (Array.from(typed).length < 2) return [];
  const words = queryWords(typed);
  const hits = [];
  for (const x of list) {
    if (x.s === typed || !words.every((w) => wordFit(x.s, w) <= 1)) continue;
    hits.push({ x, first: x.s.startsWith(typed) ? 0 : 1 });
  }
  hits.sort((a, b) => a.first - b.first || b.x.n - a.x.n || a.x.s.length - b.x.s.length || (a.x.s < b.x.s ? -1 : 1));
  const of = (kind, n) => hits.filter((h) => h.x.kind === kind).slice(0, n);
  const others = [...of("shop", 2), ...of("area", 1)];
  const products = of("product", max);
  return [...products.slice(0, Math.max(max - others.length, 2)), ...others].slice(0, max).map(({ x }) => ({ text: x.text, kind: x.kind }));
}
