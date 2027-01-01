// How a word sounds, in English letters: for putting products together (lib/productNameCore.js) and for typing mistakes in the customers' search
// (lib/searchFix.js). Pure: no lists, no database.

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
