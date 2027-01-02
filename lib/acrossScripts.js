// The same word in two kinds of letters. A phone set to Hindi or Gujarati writes down what it heard in those letters ("સેટેલાઇટ", "फोन", "बैग"), while the shop
// typed "Satellite", "Phone", "Bag". English isn't written as it sounds, so this compares the two the way a reader would: the consonants must be the same
// one after the other, and between them the vowels must be a way those English letters are said. Only for the search (lib/searchFix.js). Pure: no word list.
import { toLatin } from "./wordSound.js";

const KINDS = { kh: "k", q: "k", gh: "g", ch: "c", jh: "j", z: "j", s: "j", sh: "j", th: "t", dh: "d", ph: "f", bh: "b", w: "v" }; // consonants that are taken for each other
const kind = (c) => KINDS[c] || c;

/** What these English vowel letters can sound like, the usual way first. "aai" is आइ / આઇ, "ai" is ऐ / ઐ. */
const SAID = {
  a: "a aa e ai o", e: "e i a ai", i: "i aai aaya aay", o: "o a u au", u: "u a yu", y: "i aai aaya aay e",
  aa: "aa a", ee: "i", ii: "i", oo: "u o", uu: "u", ea: "i e", ie: "i aai e", ei: "e i ai aai", ey: "i e ai", ai: "e ai eya ei aai aa a", ay: "e ai aai aa a",
  ou: "au aau u o a", ow: "au aau o aao", au: "o au aau", aw: "o au aa a", oa: "o", oe: "o u", oi: "oi oy oya ai", oy: "oy oi oya", ue: "u yu", ui: "u i yu yui", ew: "u yu iyu", eu: "u yu",
  io: "iya iyo io a", ia: "iya iyaa aaya aay ia a", eo: "iyo i io", iu: "iya iyu iu", ya: "yaa ya iya", yo: "yo",
};

const mend = (s) => s.replace(/n(?=[pb])/g, "m"); // शैंपू: the sound in the nose before p and b is an "m"

/** English letters as they are said, still in letters: "phone" -> "fone", "light" -> "lyt", "picture" -> "pikchure". */
const english = (w) =>
  mend(
    w
      .replace(/ph/g, "f").replace(/igh(?=t|$|s$)/g, "y").replace(/(?<=u)gh(?=t|$|s$)/g, "").replace(/a(?=ll)/g, "aw").replace(/tch/g, "ch").replace(/t(?=ures?$)/g, "ch").replace(/[ts]ion(?=s?$)/g, "shan")
      .replace(/^kn/, "n").replace(/^wr/, "r").replace(/wh/g, "v").replace(/dge/g, "j").replace(/sc(?=[eiy])/g, "s").replace(/ck/g, "k").replace(/qu/g, "kv").replace(/x/g, "ks")
      .replace(/c(?=[eiy])/g, "s").replace(/c(?!h)/g, "k").replace(/chh/g, "ch")
      .replace(/([b-df-hj-np-tvxz])\1+/g, "$1")
  );

const PART = /(?:kh|gh|ch|jh|th|dh|sh|bh|ph|[b-df-hj-np-tvwxz]|^y)/y;

/** A word as its consonants and what is between them: "satelite" -> { cs: [s, t, l, t], vs: ["", "a", "e", "i", "e"] }. */
function parts(s) {
  const cs = [];
  const vs = [""];
  for (let i = 0; i < s.length; ) {
    PART.lastIndex = i;
    const m = PART.exec(s);
    const c = m && !(m[0] === "w" && i > 0 && /[aeo]/.test(s[i - 1]) && !/[aeiou]/.test(s[i + 1] || "")) ? m[0] : ""; // "brown", "yellow": that w belongs to the vowel
    if (c) {
      if (kind(c) === kind(cs.at(-1) || "") && !vs.at(-1)) vs[vs.length - 1] = "";
      else {
        cs.push(c);
        vs.push("");
      }
    } else vs[vs.length - 1] += s[i];
    i += c.length || 1;
  }
  return { cs, vs, key: cs.map(kind).join("") };
}

/** The ways to read a word: { latin, ways: [{ cs, vs, key }] }; ways is empty when there is too little of it to compare. */
export function readings(word) {
  const w = word.toLowerCase();
  const latin = /^[a-z]/.test(w);
  const forms = [];
  if (latin) {
    const e = english(w.normalize("NFD").replace(/[^a-z]/g, ""));
    forms.push(e);
    if (/g(?=[eiy])/.test(e)) forms.push(e.replace(/g(?=[eiy])/g, "j")); // "charger", but also "burger"
    if (/[aeiou]th/.test(e)) forms.push(e.replace(/(?<=[aeiou])th/g, "d")); // "leather": લેધર, लेदर
    if (/ow(?=[^aeiouy])/.test(e)) forms.push(e.replace(/ow(?=[^aeiouy])/g, "av")); // "powder": પાવડર
  } else {
    const say = (x) => mend(toLatin(x).replace(/[^a-z]/g, "").replace(/chh/g, "ch").replace(/([b-df-hj-np-tv-z])\1+/g, "$1").replace(/(?<=[^aeiou])a(?=[eo])/g, ""));
    forms.push(say(w));
    if (/(?<!^|[रર])[डડ](?![़्્])/.test(w)) forms.push(say(w.replace(/(?<!^|[रર])[डડ](?![़्્])/g, "र"))); // સાડી, साडी is "saree"
  }
  return { latin, ways: forms.map(parts).filter((p) => p.cs.length >= 2) };
}

const soft = (c) => c === "s" || c === "sh";
/** e: as the English word has it; i: as it was said. */
function consonant(e, i, first) {
  if (e === i || (e === "w" && i === "v") || (e === "v" && i === "w")) return 0;
  if (soft(e) && soft(i)) return 0.03;
  if (soft(e)) return first ? 0.6 : 0.1; // "shoes", "toys": the s is said as a z, never at the beginning
  if (soft(i)) return 0.3;
  if (/^[bdgj]h$/.test(i) && !e.endsWith("h")) return 0.3; // English has no bh, dh, gh, jh: भात is not "bat"
  return e === "z" || i === "z" ? 0.05 : 0.15;
}
function vowel(e, i, k, n, next, after) {
  const last = k === n;
  const beforeR = next === "r";
  if (e === i) return 0;
  if (!e) return k === 0 ? 0.6 : i === "a" ? 0.05 : i === "i" || i === "e" ? 0.3 : 0.5;
  if (!i && k === 0) return 0.6; // अचार is not "chair"
  if (e === "o" && i === "aa" && next === "v") return 0.05; // "flower"
  if (e === "i" && i.startsWith("aa") && !after.startsWith("e")) return 0.15; // "bike", but not "big"
  if (last && e === "e") return { "": 0, e: 0.1, i: 0.25 }[i] ?? 0.5; // not spoken at the end: "apple", "cake"
  if (!i && last) return 0.45; // खांड is not "candy"
  if (!i) return e === "e" ? 0.05 : e.length === 1 ? 0.2 : 0.5;
  if (i === "a" && beforeR && e.length === 1) return 0.02; // "shirt", "burger"
  const at = (SAID[e] || "").split(" ").indexOf(i);
  if (at >= 0) return at * 0.03;
  if (k > 1 && !last && e.length === 1 && i.length === 1) return 0.15; // not the loud part of the word: "carrot"
  return e[0] === i[0] ? 0.3 : 0.6;
}

/** How far the two readings are from each other (0: surely the same word), or null when they are different words. */
export function apart(a, b) {
  if (a.latin === b.latin) return null;
  const [eng, said] = a.latin ? [a, b] : [b, a];
  let best = null;
  for (const e of eng.ways)
    for (const s of said.ways) {
      if (e.key !== s.key) continue;
      let sum = 0;
      const n = e.cs.length;
      for (let k = 0; k <= n; k++) {
        sum += vowel(e.vs[k], s.vs[k], k, n, kind(e.cs[k] || ""), e.vs[k + 1] || "");
        if (k < n) sum += consonant(e.cs[k], s.cs[k], k === 0);
      }
      if (sum <= (n === 2 ? 0.25 : 0.45 + 0.1 * (n - 3)) && (best === null || sum < best)) best = sum;
    }
  return best;
}
