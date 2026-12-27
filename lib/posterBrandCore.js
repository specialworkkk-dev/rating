// "Nearby Deals" trust badge on the QR posters (logo + a short line above the QR). Pure rules, no database, so tests and the browser can use them.
// The badge is optional: each shop has two admin switches (rating poster, app poster), both off by default.

export const BRAND_LANGS = ["en", "hi", "gu"];
export const BRAND_TEXT_MAX = 40;
export const BRAND_DEFAULT_TEXT = { en: "Discounts on Nearby Deals", hi: "Nearby Deals पर छूट", gu: "Nearby Deals પર છૂટ" };
export const BRAND_LOGO_MAX_BYTES = 2_000_000; // the picture the admin uploads (it is shrunk to a small square before it is kept)

// The rating poster is drawn on the server with a Latin-only font, so its (English) line may only use plain letters and signs.
const LATIN = /^[\x20-\x7E\u00A0-\u024F\u2013\u2014\u2018\u2019\u201C\u201D\u00B7\u20B9]+$/;

const oneLine = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

/**
 * Check the lines the admin typed. Blank English = the default; blank Hindi / Gujarati = the English line is used.
 * Returns { data: { en, hi, gu } } (blank ones stored as "") or { error }.
 */
export function cleanBrandText(input) {
  const b = input && typeof input === "object" ? input : {};
  const data = {};
  for (const k of BRAND_LANGS) {
    const v = oneLine(b[k]);
    if (Array.from(v).length > BRAND_TEXT_MAX) return { error: `Keep each line to ${BRAND_TEXT_MAX} letters or fewer` };
    data[k] = v;
  }
  if (data.en && !LATIN.test(data.en)) return { error: "The English line can only use English letters, numbers and simple signs (it is printed on the rating poster)" };
  return { data };
}

/** The line to print in one language: its own, else the English one, else the built-in default. */
export function brandLine(text, lang) {
  const t = text && typeof text === "object" ? text : {};
  return oneLine(t[lang]) || oneLine(t.en) || BRAND_DEFAULT_TEXT[lang] || BRAND_DEFAULT_TEXT.en;
}

/** The three lines the app uses, every blank one filled as brandLine() would. */
export const brandLines = (text) => Object.fromEntries(BRAND_LANGS.map((k) => [k, brandLine(text, k)]));

/** Split a short line into one or two balanced lines for the badge. */
export function splitBrandLine(text) {
  const s = oneLine(text);
  if (Array.from(s).length <= 14 || !s.includes(" ")) return [s];
  const words = s.split(" ");
  let best = [s, ""];
  let gap = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" ");
    const b = words.slice(i).join(" ");
    const d = Math.abs(a.length - b.length);
    if (d <= gap) {
      gap = d;
      best = [a, b];
    }
  }
  return best;
}
