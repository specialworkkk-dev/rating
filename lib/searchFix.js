// Typing mistakes in the customers' search ("tometo", "onoin", "pyaj"). Pure (no database), so tests can use it.
// There is no list of words to keep: a word nobody sells is compared with the words of the products and shops that are in the app right now.
// Only asked when a search finds nothing, and the app says which word it looked for instead.
import { queryWords, searchText } from "./dealsCore.js";
import { sound } from "./wordSound.js";

const MIN = 4; // shorter words are too easily taken for another one ("rice", "ride")
const latin = (w) => /^[a-z]/.test(w);
const size = (w) => Array.from(w).length;

/** "tomatoes" -> "tomato", "onions" -> "onion"; "" when it is no English plural. What is left is always the beginning of the word, so a search for it finds the product too. */
const single = (w) => (/^[a-z]{5,}$/.test(w) && !/(ss|us|is|ies)$/.test(w) ? /^(.+(?:o|ss|sh|ch|x))es$/.exec(w)?.[1] || /^(.+)s$/.exec(w)?.[1] || "" : "");

/** The words of these texts, for `fixQuery`: { list: [{ w, n: how many texts have it, s: its sound }], all: every word in one text }. */
export function vocabulary(texts) {
  const count = new Map();
  const asTyped = new Set(); // with numbers and signs ("1", "500g", "men's"): only to know that a searched word is in the app as it is
  for (const t of texts) {
    const text = searchText(t);
    for (const w of text.split(/\s+/)) if (w) asTyped.add(w);
    for (const w of new Set([...(text.match(/[\p{L}\p{M}]+/gu) || []), ...(text.match(/[\p{L}\p{M}]+(?:[-'][\p{L}\p{M}]+)+/gu) || [])])) count.set(w, (count.get(w) || 0) + 1); // "t-shirt": whole, and its parts
  }
  const list = [];
  const forms = new Map(count);
  for (const [w, n] of count) if (single(w)) forms.set(single(w), (forms.get(single(w)) || 0) + n);
  for (const [w, n] of forms) if (size(w) >= MIN - 1) list.push({ w, n, len: size(w), s: sound(w) });
  return { list, all: `\n${[...asTyped].join("\n")}\n`, memo: new Map() };
}

/** How many letters are missing, extra, wrong or changed over (two beside each other) between a and b; more than `max`: max + 1. */
export function slips(a, b, max) {
  const x = Array.from(a);
  const y = Array.from(b);
  if (Math.abs(x.length - y.length) > max) return max + 1;
  let before = null;
  let last = y.map((_, j) => j + 1);
  last.unshift(0);
  for (let i = 1; i <= x.length; i++) {
    const row = [i];
    let least = i;
    for (let j = 1; j <= y.length; j++) {
      let v = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && x[i - 1] === y[j - 2] && x[i - 2] === y[j - 1]) v = Math.min(v, before[j - 2] + 1);
      row.push(v);
      if (v < least) least = v;
    }
    if (least > max) return max + 1;
    before = last;
    last = row;
  }
  return last[y.length];
}

/** The words that were probably meant, the likeliest first (at most three). [] when the word is fine, too short, a number, or like nothing here. */
function meant(word, v) {
  const len = size(word);
  if (len < MIN || /\p{N}/u.test(word)) return [];
  if (v.memo.has(word)) return v.memo.get(word);
  const s = sound(word);
  const max = len >= 8 ? 2 : 1;
  const close = [];
  for (const c of v.list) {
    if (s.length >= 3 && c.s === s) {
      close.push({ ...c, far: 0.5 }); // it sounds the same: "pyaj" and "pyaaz", "टमाटर" and "tamatar"
      continue;
    }
    if (latin(c.w) !== latin(word)) {
      // The same word in other letters, as phones write what was said in Hindi or Gujarati ("टोमेटो", "પોટેટો" for "Tomato", "Potato"): the sounds are compared.
      const most = s.length >= 8 ? 2 : 1;
      if (s.length < 5 || c.s.length < 5 || c.s[0] !== s[0]) continue;
      const d = slips(s, c.s, most);
      if (d <= most) close.push({ ...c, far: d + 0.5 });
      continue;
    }
    if (Math.abs(c.len - len) > max || c.len < MIN) continue;
    const same = c.w[0] === word[0];
    if (!same && len < 6) continue; // (a wrong first letter is rare: "milk" must not become "silk")
    const d = slips(word, c.w, same ? max : 1);
    if (d > (same ? max : 1)) continue;
    if (len === MIN && !(c.len === len && [...c.w].sort().join() === [...word].sort().join())) continue; // four letters: only two of them changed over
    close.push({ ...c, far: d + (same ? 0 : 0.5) });
  }
  const out = close.sort((a, b) => a.far - b.far || b.n - a.n || (a.w < b.w ? -1 : 1)).slice(0, 3).map((c) => c.w);
  if (v.memo.size > 2000) v.memo.clear();
  v.memo.set(word, out);
  return out;
}

/**
 * What to search for instead of `q`, the likeliest first: at most three searches, [] when nothing is wrong with it or nothing here is like it.
 * Words that are in the app stay as they are; when one of the others is like nothing, there is no use in looking.
 */
export function fixQuery(q, v) {
  const words = queryWords(q);
  const options = words.map((w) => (v.all.includes(w) ? null : meant(w, v)));
  if (!options.some(Boolean) || options.some((o) => o && !o.length)) return [];
  const out = [];
  for (let i = 0; i < 3; i++) out.push(words.map((w, k) => (options[k] ? options[k][Math.min(i, options[k].length - 1)] : w)).join(" "));
  return [...new Set(out)];
}
