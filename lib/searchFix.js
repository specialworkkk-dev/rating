// Typing mistakes in the customers' search ("tometo", "onoin", "pyaj"). Pure (no database), so tests can use it.
// There is no list of words to keep: a word nobody sells is compared with the words of the products and shops that are in the app right now.
// Only asked when a search finds nothing, and the app says which word it looked for instead.
import { apart, readings } from "./acrossScripts.js";
import { queryWords, searchText } from "./dealsCore.js";
import { sound } from "./wordSound.js";

const TOGETHER_MIN = 6; // letters of two words together
const PAIRS_MAX = 60_000;
const MIN = 4; // shorter words are too easily taken for another one ("rice", "ride")
const latin = (w) => /^[a-z]/.test(w);
const size = (w) => Array.from(w).length;

/** "tomatoes" -> "tomato", "onions" -> "onion"; "" when it is no English plural. What is left is always the beginning of the word, so a search for it finds the product too. */
const single = (w) => (/^[a-z]{5,}$/.test(w) && !/(ss|us|is|ies)$/.test(w) ? /^(.+(?:o|ss|sh|ch|x))es$/.exec(w)?.[1] || /^(.+)s$/.exec(w)?.[1] || "" : "");

/** The words of these texts, for `fixQuery`: { list: [{ w, n: how many texts have it, s: its sound }], all: every word in one text }. In a text, each name is on a line of its own. */
export function vocabulary(texts) {
  const count = new Map();
  const pairs = new Map(); // two words beside each other in a name, written together -> as they are: "cocacola" -> "coca cola"
  const asTyped = new Set(); // with numbers and signs ("1", "500g", "men's"): only to know that a searched word is in the app as it is
  for (const t of texts) {
    const text = searchText(t);
    for (const w of text.split(/\s+/)) if (w) asTyped.add(w);
    for (const line of text.split("\n")) {
      const ws = line.match(/[\p{L}\p{M}]+/gu) || [];
      for (let i = 1; i < ws.length && pairs.size < PAIRS_MAX; i++) if (ws[i - 1].length + ws[i].length >= TOGETHER_MIN) pairs.set(ws[i - 1] + ws[i], `${ws[i - 1]} ${ws[i]}`);
    }
    for (const w of new Set([...(text.match(/[\p{L}\p{M}]+/gu) || []), ...(text.match(/[\p{L}\p{M}]+(?:[-'][\p{L}\p{M}]+)+/gu) || [])])) count.set(w, (count.get(w) || 0) + 1); // "t-shirt": whole, and its parts
  }
  const list = [];
  const forms = new Map(count);
  for (const [w, n] of count) if (single(w)) forms.set(single(w), (forms.get(single(w)) || 0) + n);
  for (const [w, n] of forms) if (size(w) >= MIN - 1) list.push({ w, n, len: size(w), s: sound(w) });
  return { list, pairs, sounds: null, across: null, all: `\n${[...asTyped].join("\n")}\n`, memo: new Map() };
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

/** The words (and pairs of words) here that are this one in other letters: "ફોન" and "phone"; [{ w, n, far }]. */
function inOtherLetters(word, v) {
  if (!v.across) {
    // by their consonants, so that a search looks at a few words only
    v.across = new Map();
    const add = (c) => {
      const r = readings(c.w.replace(/ /g, ""));
      for (const key of new Set(r.ways.map((x) => x.key))) (v.across.get(key) || v.across.set(key, []).get(key)).push({ ...c, r });
    };
    for (const c of v.list) {
      add(c);
      if (/^[a-z]{2,3}[^s]s$/.test(c.w)) add({ ...c, w: c.w.slice(0, -1) }); // "bags" is found by "bag" too
    }
    for (const text of v.pairs.values()) add({ w: text, n: 0 });
  }
  const r = readings(word);
  const out = new Map();
  for (const key of new Set(r.ways.map((x) => x.key)))
    for (const c of v.across.get(key) || []) {
      const far = apart(r, c.r);
      if (far !== null) out.set(c.w, { w: c.w, n: c.n, far });
    }
  return [...out.values()];
}

/** The words that were probably meant, the likeliest first (at most three). [] when the word is fine, too short, a number, or like nothing here. */
function meant(word, v) {
  const s = sound(word);
  const len = latin(word) ? size(word) : Math.max(size(word), s.length); // (Hindi and Gujarati need fewer letters: "ફોન" is "phone")
  if (len < MIN - (latin(word) ? 0 : 1) || /\p{N}/u.test(word)) return [];
  if (v.memo.has(word)) return v.memo.get(word);
  const max = len >= 8 ? 2 : 1;
  const close = inOtherLetters(word, v);
  for (const c of v.list) {
    if (s.length >= 3 && c.s === s) {
      close.push({ ...c, far: 0.5 }); // it sounds the same: "pyaj" and "pyaaz", "टमाटर" and "tamatar"
      continue;
    }
    if (latin(c.w) !== latin(word)) {
      // (The same word in other letters is found above. A long one may have a letter that is not the same.)
      const most = s.length >= 8 ? 2 : 1;
      if (s.length < 7 || c.s.length < 7 || c.s[0] !== s[0]) continue;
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
  const out = [...new Set(close.sort((a, b) => a.far - b.far || b.n - a.n || (a.w < b.w ? -1 : 1)).map((c) => c.w))].slice(0, 3);
  if (v.memo.size > 2000) v.memo.clear();
  v.memo.set(word, out);
  return out;
}

/** The same letters with the space elsewhere, or one small mistake over two words: "cocacola" and "coca cola" find "Coca cola", "Cocacola" and "Coco cola". "" when nothing here is like it. */
function together(joined, v) {
  if (size(joined) < TOGETHER_MIN || /\p{N}/u.test(joined)) return "";
  if (v.pairs.has(joined)) return v.pairs.get(joined);
  if (v.memo.has(`+${joined}`)) return v.memo.get(`+${joined}`);
  if (!v.sounds) {
    // by how they sound, in groups that begin alike
    v.sounds = new Map();
    const add = (s, text) => s.length >= TOGETHER_MIN - 1 && (v.sounds.get(s[0]) || v.sounds.set(s[0], []).get(s[0])).push({ s, text });
    for (const [k, text] of v.pairs) add(sound(k), text);
    for (const c of v.list) add(c.s, c.w);
  }
  const s = sound(joined);
  let best = "";
  let near = "";
  if (s.length >= TOGETHER_MIN - 1)
    for (const c of v.sounds.get(s[0]) || []) {
      if (c.s === s) {
        best = c.text;
        break;
      }
      if (!near && s.length >= 7 && slips(s, c.s, 1) === 1) near = c.text;
    }
  if (!best) best = inOtherLetters(joined, v).sort((a, b) => a.far - b.far || b.n - a.n)[0]?.w || near; // "ટી-શર્ટ", "आइसक्रीम"
  if (v.memo.size > 2000) v.memo.clear();
  v.memo.set(`+${joined}`, best);
  return best;
}

/** The search with one word, or two beside each other, written the way the app has them together. */
function respaced(words, v) {
  const out = [];
  for (let i = 0; i < words.length; i++)
    for (const n of [2, 1]) {
      if (i + n > words.length || (n === 1 && v.all.includes(words[i]))) continue;
      const to = together(words.slice(i, i + n).join(""), v);
      if (to && to !== words.slice(i, i + n).join(" ")) out.push([...words.slice(0, i), to, ...words.slice(i + n)].join(" "));
    }
  return out.slice(0, 2);
}

/**
 * What to search for instead of `q`, the likeliest first: at most five searches, [] when nothing is wrong with it or nothing here is like it.
 * Words that are in the app stay as they are; when one of the others is like nothing, there is no use in looking.
 */
export function fixQuery(q, v) {
  const words = queryWords(q);
  const options = words.map((w) => (v.all.includes(w) ? null : meant(w, v)));
  const other = respaced(words, v);
  if (!options.some(Boolean) || options.some((o) => o && !o.length)) return [...new Set(other)];
  const out = [];
  for (let i = 0; i < 3; i++) out.push(words.map((w, k) => (options[k] ? options[k][Math.min(i, options[k].length - 1)] : w)).join(" "));
  return [...new Set([...out, ...other])];
}
