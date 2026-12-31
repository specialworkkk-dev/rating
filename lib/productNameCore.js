// "Kashmiri apple", "Fresh aple 1 kg", "सेब" and "સફરજન (new stock)" are one product: Apple. Used only by the admin's Trending page, to add up
// what different shops sell under different names. Nothing here changes what an owner typed or what a customer sees or finds.
// Pure (no database), so tests can use it.
//
// How a name is read:
//  1. Every word is written the way it sounds in English letters (टमाटर, ટમાટર, tamatar and tamaatar become one), so scripts and spellings meet.
//  2. Quantities, prices, sizes, colours, places and praise ("1 kg", "Kashmiri", "fresh") are left out.
//  3. A made thing wins over what is in it, in any order ("cheese burger", "burger cheese": Burger). Else the LAST naming word says what it is, in
//     English, Hindi and Gujarati alike: "tomato ketchup" is a ketchup, "Kashmiri apple" an apple. A list of everyday products (lib/productWords.js) says which words name a product, with small typing mistakes allowed.
//  4. A product that is not on the list keeps its own name, and joins a shorter one that somebody else also sells ("Zari dupion" -> "Dupion").
// When it isn't sure it keeps two products apart: two lines for one product are easier to see through than one line for two.
import { DROP, KEEP_PAIR, PRODUCTS, VARIETY } from "./productWords.js";

// ---- one spelling for a word ----

const CONS = "k kh g gh n ch chh j jh n t th d dh n t th d dh n n p f b bh m y r r l l l v s s s h".split(" "); // from क / ક on
const VOWEL = { 5: "a", 6: "aa", 7: "i", 8: "i", 9: "u", 10: "u", 11: "ri", 13: "e", 14: "e", 15: "e", 16: "ai", 17: "o", 18: "o", 19: "o", 20: "au" };
const SIGN = { 0x3e: "aa", 0x3f: "i", 0x40: "i", 0x41: "u", 0x42: "u", 0x43: "ri", 0x45: "e", 0x46: "e", 0x47: "e", 0x48: "ai", 0x49: "o", 0x4a: "o", 0x4b: "o", 0x4c: "au" };

/** Hindi or Gujarati letters as they sound, in English letters: सेब -> "seb", સફરજન -> "safarjan". (The two scripts have the same order of letters.) */
export function toLatin(word) {
  const out = []; // [text, isVowel, isShortA]
  const chars = [...word.normalize("NFD")];
  for (let i = 0; i < chars.length; i++) {
    const code = chars[i].codePointAt(0);
    const at = code >= 0x0900 && code <= 0x097f ? code - 0x0900 : code >= 0x0a80 && code <= 0x0aff ? code - 0x0a80 : -1;
    if (at < 0) out.push([chars[i], /[aeiou]/.test(chars[i])]);
    else if (at >= 0x15 && at <= 0x39) {
      let c = CONS[at - 0x15];
      if ((chars[i + 1]?.codePointAt(0) & 0x7f) === 0x3c) {
        c = { 0x21: "r", 0x22: "rh", 0x1c: "z" }[at] || c; // ड़ ढ़ ज़
        i++;
      }
      out.push([c, false]);
      const next = chars[i + 1]?.codePointAt(0);
      const sign = next >= 0x0900 && next <= 0x0aff ? next & 0x7f : -1;
      if (sign === 0x4d) i++; // joined to the next letter
      else if (SIGN[sign]) out.push([SIGN[sign], true]), i++;
      else out.push(["a", true, true]);
    } else if (VOWEL[at]) out.push([VOWEL[at], true]);
    else if (at === 1 || at === 2) {
      // કેળાં, પાંઉ: only a sound in the nose at the end and before a vowel; before another letter an "n" (भिंडी)
      const next = chars[i + 1]?.codePointAt(0);
      if (next >= 0x0900 && next <= 0x0aff && (next & 0x7f) >= 0x15) out.push(["n", false]);
    }
  }
  if (out.length > 2 && out.at(-1)[2]) out.pop(); // the short "a" at the end is not spoken
  for (let i = out.length - 3; i > 1; i--) if (out[i][2] && !out[i - 1][1] && out[i - 2][1] && !out[i + 1][1] && out[i + 2]?.[1]) out.splice(i, 1); // nor one between two others: saf(a)rajan
  return out.map((x) => x[0]).join("");
}

/** The sound of a word, so that usual ways of spelling it are the same: pyaaz, pyaz, pyaj; apple, aple; shrikhand, srikhand. */
export function sound(word) {
  let s = toLatin(word.toLowerCase()).normalize("NFD").replace(/[^a-z0-9]/g, "");
  s = s.replace(/ph/g, "f").replace(/jh/g, "j").replace(/w/g, "v").replace(/z/g, "j").replace(/q/g, "k").replace(/x/g, "ks").replace(/ck/g, "k").replace(/c(?![heiy])/g, "k").replace(/chh/g, "ch").replace(/sh/g, "s");
  s = s.replace(/aa+/g, "a").replace(/ee+|ii+/g, "i").replace(/oo+|uu+/g, "u").replace(/([a-z])\1+/g, "$1").replace(/(?<=..)(?:y|ey|ie)$/, "i");
  return s;
}
/** Without an English plural ending. */
const single = (s) => (s.length > 4 && /[^aiu]es$/.test(s) && /(?:s|ch|o|j)es$/.test(s) ? s.slice(0, -2) : s.length > 3 && /[^s]s$/.test(s) ? s.slice(0, -1) : s);

/** Whether one typing mistake (a letter missing, extra, wrong, or two changed over) makes one from the other. */
export function oneOff(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const x = a.slice(i, a.length - j);
  const y = b.slice(i, b.length - j);
  return (x.length <= 1 && y.length <= 1) || (x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0]);
}

// ---- the lists, by sound ----

const words = (s) => s.trim().split(/\s+/).filter(Boolean);
const drop = new Set(words(DROP).map(sound));
const variety = new Set(words(VARIETY).map(sound));
const keepPair = new Map(words(KEEP_PAIR).flatMap((line) => line.split("=").map((w, _, all) => [sound(w), all[0]]))); // sound -> the word shown
const pairOf = (s) => keepPair.get(s) || keepPair.get(single(s));
const KNOWN = new Map(); // "sound" or "sound sound" -> { label, type }
const OTHER = new Map(); // a word that names two products of different kinds ("pan"): the second
let LONGEST = 1;
for (const [type, text] of Object.entries(PRODUCTS))
  for (const line of text.split("\n")) {
    const [label, more = ""] = line.split(":").map((x) => x.trim());
    if (!label) continue;
    const item = { label, type };
    for (const alias of [label.replace(/\s+/g, "_"), ...words(more)]) {
      const s = alias.split("_").map(sound);
      LONGEST = Math.max(LONGEST, s.length);
      for (const k of [s.join(" "), ...(s.length > 1 ? [s.join("")] : []), [...s.slice(0, -1), single(s.at(-1))].join(" ")]) {
        if (!KNOWN.has(k)) KNOWN.set(k, item);
        else if (KNOWN.get(k) !== item && KNOWN.get(k).type !== type) OTHER.set(k, item);
      }
    }
  }

const isWord = new Set([...KNOWN.keys()].flatMap((k) => k.split(" ")).concat([...drop], [...variety], [...keepPair.keys()]));
const near = new Map(); // for typing mistakes: first letter + length -> words
for (const k of isWord) if (k.length >= 5 && !drop.has(k)) for (const n of [-1, 0, 1]) (near.get(k[0] + (k.length + n)) || near.set(k[0] + (k.length + n), []).get(k[0] + (k.length + n))).push(k);
const hard = (s) => s.replace(/[aeiou]/g, "");
const bones = (s) => hard(s) + [...s].sort().join("");

const memo = new Map();
/** The word that was meant: "onoin" -> "onion", "jelabi" -> "jalebi". Only for 5 letters and more, and only when it can be just one product. */
function meant(s) {
  if (s.length < 5 || isWord.has(s) || isWord.has(single(s))) return s;
  if (memo.has(s)) return memo.get(s);
  const all = near.get(s[0] + s.length) || [];
  let close = all.filter((k) => oneOff(s, k));
  if (!close.length) close = all.filter((k) => k.length === s.length && bones(k) === bones(s)); // two vowels changed places
  if (!close.length) close = all.filter((k) => hard(k).length >= 5 && hard(k) === hard(s)); // a long word with only its vowels wrong
  const what = new Set(close.map((k) => KNOWN.get(k)?.label || k));
  const found = what.size === 1 ? close[0] : s;
  if (memo.size > 20_000) memo.clear();
  memo.set(s, found);
  return found;
}
const known = (s) => KNOWN.get(s) || KNOWN.get(single(s)) || null;

// ---- one name ----

const EAT = new Set(["vegetables", "food", "sweets", "grocery"]);
/** "Apple" in Electronics is not the fruit. Things to eat and other things are told apart; owners mix up the kinds within each. */
const fits = (type, category) => !category || category === "other" || category === "health" || type === "health" || EAT.has(type) === EAT.has(category);
/** "ragda wali", "light vala": with ragda, with a light. The word before says how it is, not what it is. */
const WITH = new Set(["vali", "vala", "valo", "valu", "vale"]);

const SPLIT = /[,;:|/()[\]{}*•।\n]+|\s[-–—]+\s|\.\s|(?<![\p{L}\p{M}])(?:with|sathe|saathe|ke saath|ke sath|only|at just|से|साथ|સાથે)(?![\p{L}\p{M}])/giu;
const AND = /\s*(?:&|\+|(?<![\p{L}\p{M}])(?:and|n|aur|ane|और|અને)(?![\p{L}\p{M}]))\s*/giu;
const OWNER = /(?<=[\u0a80-\u0aff]{2})ન(?:ું|ુ|ા|ી|ો)$/u; // વાળનું -> વાળ
const UNIT = /(\p{N}+(?:[.,]\p{N}+)?)(?=\p{L})/gu; // "1kg" -> "1 kg"

/** The words of a part of the name that say something: [{ s (sound), as (as typed), item, pair }]. */
function read(part, category) {
  const list = part.replace(UNIT, "$1 ").split(/[^\p{L}\p{M}\p{N}'’]+/u).map((w) => w.replace(/['’](?:s)?/gu, "")).filter(Boolean).map((as) => {
    let s = sound(as) || as.toLowerCase();
    const base = OWNER.test(as) && !isWord.has(s) ? sound(as.replace(OWNER, "")) : "";
    if (isWord.has(base)) s = base;
    return { as, s: meant(s) };
  });
  for (let i = list.length - 1; i > 0; i--) if (WITH.has(list[i].s) && list.length > 2) list.splice(i - 1, 2), i--;
  const out = [];
  for (let i = 0; i < list.length; ) {
    let n = Math.min(LONGEST, list.length - i);
    let item = null;
    for (; n > 1; n--) {
      const run = list.slice(i, i + n).map((w) => w.s);
      if ((item = KNOWN.get(run.join(" ")) || (n === 2 && KNOWN.get(run.join(""))) || KNOWN.get([...run.slice(0, -1), single(run.at(-1))].join(" ")))) break;
    }
    const w = list[i];
    const here = list.slice(i, i + n);
    i += n;
    if (item) out.push({ s: here.map((x) => x.s).join(" "), as: here.map((x) => x.as).join(" "), item });
    else if (/\p{N}/u.test(w.as)) out.push({ ...w, skip: true }); // "15", "a12", "5kg"
    else {
      const pair = pairOf(w.s);
      let item = pair && !KNOWN.has(w.s) ? null : drop.has(w.s) ? KNOWN.get(w.s) || null : known(w.s);
      if (item && !fits(item.type, category) && OTHER.has(w.s)) item = OTHER.get(w.s);
      // `shy`: "top", "good" (also gud, jaggery): a product only when nothing else in the name is one.
      out.push({ ...w, item, pair, shy: Boolean(item) && drop.has(w.s), skip: !item && !pair && (drop.has(w.s) || Array.from(w.as).length < 2), kind: !item && variety.has(w.s) });
    }
  }
  const clear = out.some((w) => (w.item && !w.shy) || w.pair);
  return out.filter((w) => !w.skip && !(w.shy && clear));
}

const GENERAL = new Set(["Fruit", "Vegetables", "Sweets"]); // "Apple fruit" is Apple
const HOLDS = new Set(["Bag", "Glass", "Bottle", "Jar", "Bucket", "Utensils"]); // "Onion 10 kg bag", "big glass": what the food comes in
const LIGHT = new Set(["Chocolate", "Mobile phone", "Laptop", "Television", "Rose", "Flowers"]); // often only the flavour of a thing, or what it is for ("charger iphone")
const together = (labels) => {
  const list = [...labels].sort();
  return { key: list.join(" + "), label: list.join(" + "), sure: true };
};

/** What one part names: { key, label, sure } or null when it is only a quantity, a colour or a place. */
function partOf(part, category) {
  const bits = part.split(/(?<![\p{L}\p{M}])(?:for|mate|maate|ke liye|के लिए|માટે)(?![\p{L}\p{M}])/iu); // "cover for mobile" is a mobile cover
  let list = read(bits[0], category);
  if (bits.length > 1 && list.length && list.at(-1).pair) list = [...read(bits.slice(1).join(" "), category), ...list];
  const said = list.filter((w) => !w.kind); // without varieties, places and materials
  if (!said.length) return list.length ? { key: "", words: list } : null;
  const eat = said.some((w) => w.item && EAT.has(w.item.type));
  // How much a word says about what is sold. 0: nothing.
  const weight = said.map((w, i) => {
    if (w.pair && (!w.item || i > 0)) return i > 0 ? 2 : w.item ? 1.5 : 0.3; // "oil", "cover": with what it is of before it
    if (!w.item || !fits(w.item.type, category)) return 0;
    if (GENERAL.has(w.item.label) || (eat && HOLDS.has(w.item.label))) return 0.4;
    if (w.item.type === "vegetables") return 1;
    return w.item.type === "grocery" || LIGHT.has(w.item.label) ? 1.5 : 2;
  });
  const most = Math.max(...weight);
  const at = weight.lastIndexOf(most);
  const w = said[at];
  if (most === 0) {
    const own = said.map((x) => single(x.s));
    return { key: `~${own.join(" ")}`, label: said.map((x) => x.as).join(" "), sure: false, s: own };
  }
  if (w.pair && (!w.item || at > 0)) {
    const before = said[at - 1];
    const whole = before && (KNOWN.get(`${before.s} ${sound(w.pair)}`) || KNOWN.get(`${before.s} ${w.s}`) || (before.item && KNOWN.get(`${before.item.label.split(" ").map(sound).join(" ")} ${sound(w.pair)}`))); // "cover for mobile" is on the list as "mobile cover"
    if (whole) return { key: whole.label, label: whole.label, sure: true };
    if (w.pair === "leaves" && before?.item?.type === "vegetables") return { key: before.item.label, label: before.item.label, sure: true }; // "methi leaves"
    if (!before) return { key: `~${w.pair}`, label: w.pair, sure: false, s: [w.pair] };
    return { key: `${before.item ? before.item.label : single(before.s)} ${w.pair}`, label: `${before.item ? before.item.label : before.as} ${w.pair}`, sure: true };
  }
  // Two raw things side by side are sold together ("Aloo pyaz"), as with "and" between them.
  if (most === 1 && weight[at - 1] === 1 && said[at - 1].item !== w.item) return together([said[at - 1].item.label, w.item.label]);
  return { key: w.item.label, label: w.item.label, sure: true };
}

/**
 * What a product name is about: { key, label, sure, s? }. The same key = the same product. `sure`: found by the list of products; else `s` holds
 * its own words, for groupNames to compare. `category`: the one the owner chose, or "".
 */
export function productOf(name, category = "") {
  const text = String(name || "").normalize("NFC").replace(/\p{Cf}/gu, "").replace(/(?<=\p{L})[-‐‑_](?=\p{L})/gu, " ");
  const parts = text.split(SPLIT).filter((p) => p && /\p{L}/u.test(p));
  let first = null;
  for (const part of parts) {
    // Two things sold together are a product of their own ("Potato + Onion"), unless both are the same or one is no product.
    const both = part.split(AND).filter((p) => /\p{L}/u.test(p)).map((p) => partOf(p, category)).filter((p) => p?.key);
    if (both.length > 1 && both.every((p) => p.sure)) {
      const set = new Set(both.map((p) => p.label));
      if (set.size > 1) return together(set);
    }
    const got = both.find((p) => p.sure) || partOf(part.replace(AND, " "), category) || null;
    if (got?.sure) return got;
    if (got?.key && !first) first = got;
  }
  if (first) return first;
  const plain = words(text.toLowerCase()).map(sound).filter(Boolean); // only a colour, a place or a number: the name as it is
  return { key: `~${plain.join(" ") || text.trim().toLowerCase()}`, label: text.trim() || "(no name)", sure: false, s: plain };
}

/** The spelling used most; when equal, the shortest, then by the alphabet. */
function common(list) {
  const n = new Map();
  for (const x of list) n.set(x, (n.get(x) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length || (a[0] < b[0] ? -1 : 1))[0]?.[0] || "";
}
const capital = (s) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

/**
 * Puts items [{ name, category? }] that are the same product together: Map(key -> { key, label, items }).
 * Names that are not on the list are compared with each other: the same words in another order, one typing mistake in a long name, and a longer
 * name whose last word is sold by itself too ("Zari dupion" and "Dupion").
 */
export function groupNames(items) {
  const read1 = new Map();
  const by = new Map();
  for (const it of items) {
    const id = `${it.category || ""}|${it.name}`;
    let p = read1.get(id);
    if (!p) read1.set(id, (p = productOf(it.name, it.category || "")));
    const key = p.sure ? p.key : `~${[...(p.s || [])].sort().join(" ") || p.key}`;
    const g = by.get(key) || by.set(key, { key, sure: p.sure, s: p.s, labels: [], items: [] }).get(key);
    g.labels.push(p.label);
    g.items.push(it);
  }
  const join = (from, to) => {
    to.items.push(...from.items);
    by.delete(from.key);
  };
  // Largest first, so a rare spelling joins the usual one and never the other way round.
  const own = [...by.values()].filter((g) => !g.sure).sort((a, b) => b.items.length - a.items.length || (a.key < b.key ? -1 : 1));
  for (const g of own) {
    if (g.s?.length < 2) continue;
    const head = by.get(`~${g.s.at(-1)}`);
    if (head && head !== g && !pairOf(g.s.at(-1))) join(g, head);
  }
  const cuts = new Map(); // a name with one letter left out -> the group: two names that share one are one mistake apart
  for (const g of own) {
    if (!by.has(g.key) || g.key.length < 9) continue;
    const k = g.key.slice(1);
    const forms = [k, ...Array.from(k, (_, i) => k.slice(0, i) + k.slice(i + 1))];
    const twin = forms.map((f) => cuts.get(f)).find((t) => t && t.key[1] === k[0] && oneOff(t.key.slice(1), k));
    if (twin) join(g, twin);
    else for (const f of forms) if (!cuts.has(f)) cuts.set(f, g);
  }
  return new Map([...by].map(([key, g]) => [key, { key, label: g.sure ? capital(g.labels[0]) : capital(common(g.labels)), items: g.items }]));
}
