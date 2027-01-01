// Products on discount ("Nearby Deals"): the rules that don't need a database. Pure, so tests can use it.

export const DEAL_KINDS = ["open", "directions", "call"]; // what a customer can tap, counted once per person per day
export const DEAL_NAME_MAX = 60;
export const DEAL_PRICE_MAX = 10_000_000;
export const DEAL_MAX_DAYS = 60; // a deal can run for at most this long (keeps the list fresh)
export const DEAL_DEFAULT_DAYS = 7;
export const DEALS_LIMIT_MAX = 50;

// What kind of product it is, so customers can filter ("Food", "Fashion"...). Optional for the owner.
export const DEAL_CATEGORIES = [
  { id: "food", emoji: "🍲", en: "Food", hi: "खाना", gu: "ખાણી-પીણી" },
  { id: "vegetables", emoji: "🥬", en: "Vegetables & fruit", hi: "सब्ज़ी और फल", gu: "શાકભાજી અને ફળ" },
  { id: "sweets", emoji: "🍰", en: "Sweets & bakery", hi: "मिठाई और बेकरी", gu: "મીઠાઈ અને બેકરી" },
  { id: "grocery", emoji: "🛒", en: "Grocery", hi: "किराना", gu: "કરિયાણું" },
  { id: "fashion", emoji: "👗", en: "Fashion", hi: "फैशन", gu: "ફેશન" },
  { id: "electronics", emoji: "📱", en: "Electronics", hi: "इलेक्ट्रॉनिक्स", gu: "ઇલેક્ટ્રોનિક્સ" },
  { id: "beauty", emoji: "💄", en: "Beauty", hi: "ब्यूटी", gu: "બ્યુટી" },
  { id: "home", emoji: "🏠", en: "Home", hi: "घर का सामान", gu: "ઘરવખરી" },
  { id: "health", emoji: "💊", en: "Health", hi: "स्वास्थ्य", gu: "આરોગ્ય" },
  { id: "kids", emoji: "🧸", en: "Kids & toys", hi: "बच्चे और खिलौने", gu: "બાળકો અને રમકડાં" },
  { id: "other", emoji: "✨", en: "Other", hi: "अन्य", gu: "અન્ય" },
];
// Three more kinds that "Fashion" used to hold together (a customer looking for shoes had to open Fashion and look through clothes and
// jewellery). Owners are offered them only while the admin has switched on "New category chips" (lib/nearbyOptsCore.js); a product that
// already carries one always shows it, and saving one is always accepted.
export const EXTRA_CATEGORIES = [
  { id: "footwear", emoji: "👟", en: "Footwear", hi: "जूते-चप्पल", gu: "જૂતા-ચંપલ" },
  { id: "bags", emoji: "👜", en: "Bags & purses", hi: "बैग और पर्स", gu: "બેગ અને પર્સ" },
  { id: "jewellery", emoji: "💍", en: "Jewellery", hi: "ज्वेलरी", gu: "જ્વેલરી" },
];
export const ALL_CATEGORIES = [...DEAL_CATEGORIES, ...EXTRA_CATEGORIES];
/** The categories an owner may pick from: the usual eleven, plus the three extra ones when the admin switched them on. */
export const categoriesFor = (newChips) => (newChips ? [...DEAL_CATEGORIES.slice(0, 5), ...EXTRA_CATEGORIES, ...DEAL_CATEGORIES.slice(5)] : DEAL_CATEGORIES);
export const DEAL_CATEGORY_IDS = ALL_CATEGORIES.map((c) => c.id);
export const categoryById = (id) => ALL_CATEGORIES.find((c) => c.id === id) || null;

const DAY_MS = 86_400_000;
const IST_MS = 5.5 * 3_600_000;

export const NOT_INDIA = "The location doesn't look like a place in India. Tap “Use my location” while you are at the shop.";
/** The same for the admin, who types or pastes the place and has no such button. */
export const NOT_INDIA_ADMIN = "That place isn’t in India. Check the order of the two numbers: first the one near 23, then the one near 72.";

/** Today in India as "YYYY-MM-DD". */
export const istToday = (now = new Date()) => new Date(now.getTime() + IST_MS).toISOString().slice(0, 10);

/** The last moment (India time) of a "YYYY-MM-DD" day, as a Date; null if it isn't a real date. */
export function endOfIstDay(key) {
  if (typeof key !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const d = new Date(`${key}T23:59:59.999+05:30`);
  return Number.isNaN(d.getTime()) || d.toISOString() === "Invalid Date" || istToday(d) !== key ? null : d;
}

/** Hindi (०-९) and Gujarati (૦-૯) digits turned into 0-9, so a number typed on a Hindi or Gujarati keyboard is read as typed. */
export const asciiDigits = (v) =>
  String(v).replace(/[\u0966-\u096F\u0AE6-\u0AEF]/g, (ch) => String(ch.charCodeAt(0) - (ch.charCodeAt(0) >= 0x0ae6 ? 0x0ae6 : 0x0966)));

// A comma between digit groups as written in India (1,23,456) or elsewhere (1,234,567): only a thousands mark.
const GROUPED = /^(\d{1,3}(,\d{3})+|\d{1,2}(,\d{2})*,\d{3})(\.\d+)?$/;
// "499,50": a comma with one or two digits after it and no grouping is a decimal comma ("499.50"), not ₹49,950.
const DECIMAL_COMMA = /^\d+,\d{1,2}$/;

const money = (v) => {
  if (v === "" || v == null) return null;
  let s = asciiDigits(v).replace(/[₹\s]/g, "");
  if (s === "") return null;
  if (s.includes(",")) {
    if (GROUPED.test(s)) s = s.replace(/,/g, "");
    else if (DECIMAL_COMMA.test(s)) s = s.replace(",", ".");
    else return NaN; // a comma we can't read ("1,2,3"): ask again rather than guess
  }
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n > DEAL_PRICE_MAX) return NaN;
  return Math.round(n * 100) / 100;
};

/** Percent off from two prices (whole number), or null. */
export const percentFrom = (oldPrice, newPrice) =>
  oldPrice > 0 && newPrice != null && newPrice >= 0 && newPrice < oldPrice ? Math.min(99, Math.round(((oldPrice - newPrice) / oldPrice) * 100)) : null; // ₹999 → ₹1 is 99%, never "100% off"

/**
 * The price part of a product, shared by the save (cleanDeal) and by the live preview on the owner's form, so both always agree.
 * Takes { oldPrice, newPrice, percent } as typed. Returns { oldPrice, newPrice, percent } with the missing figure worked out,
 * or { error, code } (code: "num" | "pct" | "zero" | "none" | "order" | "tiny").
 */
export function workOutPrices(b) {
  let oldPrice = money(b.oldPrice);
  let newPrice = money(b.newPrice);
  let percent = b.percent === "" || b.percent == null || String(b.percent).trim() === "" ? null : Number(asciiDigits(b.percent).replace(/[%\s]/g, ""));
  if (Number.isNaN(oldPrice) || Number.isNaN(newPrice)) return { error: "Prices must be numbers (in rupees)", code: "num" };
  if (percent != null && (!Number.isFinite(percent) || percent < 1 || percent > 95)) return { error: "The discount must be between 1% and 95%", code: "pct" };
  if (oldPrice === 0 || newPrice === 0) return { error: "A price must be more than ₹0", code: "zero" };
  if (newPrice == null && percent == null) return { error: "Add the new price, or the discount in %", code: "none" };
  if (oldPrice != null && newPrice != null && newPrice >= oldPrice) return { error: "The new price must be lower than the old price", code: "order" };

  if (oldPrice != null && newPrice != null) percent = percentFrom(oldPrice, newPrice);
  else if (oldPrice != null && percent != null) newPrice = Math.round(oldPrice * (100 - percent)) / 100;
  if (percent != null) percent = Math.round(percent);
  if (percent != null && percent < 1) return { error: "That is less than 1% off. Please check the prices", code: "tiny" };
  return { oldPrice, newPrice, percent };
}

/**
 * The owner's price boxes after typing in one of them. With an old price, "new price" and "% off" say the same thing, so
 * typing one empties the other (it is then worked out); otherwise the older figure would silently win over what was typed.
 */
export function typedPriceBox(boxes, key, value) {
  const next = { ...boxes, [key]: value };
  // An old price typed last, with both others filled: the new price is what the customer pays, so the % is worked out again.
  if (key === "oldPrice" && String(value).trim() !== "" && String(boxes.newPrice ?? "").trim() !== "") next.percent = "";
  if (String(boxes.oldPrice ?? "").trim() !== "" && String(value).trim() !== "") {
    if (key === "percent") next.newPrice = "";
    if (key === "newPrice") next.percent = "";
  }
  return next;
}

/**
 * Check what the owner typed for one product.
 * Needs a name and a discount: a new price, or a percent off. The missing figure is worked out.
 * `maxDays`: the most days it may stay listed, today included (the admin's rule for this shop).
 * @returns {{ data } | { error }}
 */
export function cleanDeal(input, now = new Date(), maxDays = DEAL_MAX_DAYS) {
  const b = input && typeof input === "object" ? input : {};
  const name = typeof b.name === "string" ? b.name.replace(/\s+/g, " ").trim() : "";
  if (name.length < 2 || name.length > DEAL_NAME_MAX) return { error: `Write the product name (2–${DEAL_NAME_MAX} letters)` };

  const prices = workOutPrices(b);
  if (prices.error) return { error: prices.error };
  const { oldPrice, newPrice, percent } = prices;

  const category = b.category == null || b.category === "" ? "" : b.category;
  if (category && !DEAL_CATEGORY_IDS.includes(category)) return { error: "Choose a category from the list, or leave it blank" };

  const endsOn = typeof b.endsOn === "string" ? b.endsOn.trim() : "";
  const endsAt = endOfIstDay(endsOn);
  if (!endsAt) return { error: "Choose the last day of the discount" };
  if (endsOn < istToday(now)) return { error: "The last day can't be in the past" };
  if (endsOn > istToday(new Date(now.getTime() + (maxDays - 1) * DAY_MS))) return { error: `A product can stay listed for at most ${maxDays} day${maxDays === 1 ? "" : "s"}. You can add it again later.` };

  return { data: { name, oldPrice, newPrice, percent, endsAt, ...(category ? { category } : {}) } };
}

/** The shop's location as typed/saved by the owner or admin. */
export function cleanLocation(input) {
  const b = input && typeof input === "object" ? input : {};
  const lat = Number(b.lat);
  const lng = Number(b.lng);
  // India only: stops a wrong sign or a swapped pair from putting the shop in the sea.
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 6 || lat > 37.6 || lng < 68 || lng > 97.5) {
    return { error: NOT_INDIA };
  }
  const area = typeof b.area === "string" ? b.area.replace(/\s+/g, " ").trim().slice(0, 60) : "";
  const address = typeof b.address === "string" ? b.address.replace(/\s+/g, " ").trim().slice(0, 160) : "";
  if (area.length < 3) return { error: "Write your area and city, for example “Satellite, Ahmedabad”" };
  return { data: { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5, area, address } };
}

/**
 * A place pasted by the admin: a full Google Maps link ("…/@23.03,72.52,17z", "?q=23.03,72.52", "…!3d23.03!4d72.52")
 * or just "23.03, 72.52". Returns { lat, lng } or null. (A short maps.app.goo.gl link has no numbers in it, so it can't be read here.)
 */
export function parseMapsPoint(text) {
  if (typeof text !== "string") return null;
  const s = text.trim().slice(0, 600);
  const NUM = "(-?\\d{1,3}(?:\\.\\d+)?)";
  const tries = [
    new RegExp(`!3d${NUM}!4d${NUM}`),
    new RegExp(`@${NUM},\\s*${NUM}`),
    new RegExp(`[?&](?:q|ll|query|destination)=${NUM}(?:,|%2C)\\s*\\+?${NUM}`, "i"),
    new RegExp(`/(?:search|place)/${NUM}(?:,|%2C)(?:\\s|\\+|%20)*${NUM}`, "i"), // …/maps/search/23.02,+72.57
    new RegExp(`^${NUM}\\s*[, ]\\s*${NUM}$`),
  ];
  for (const re of tries) {
    const m = re.exec(s);
    if (m) return { lat: Number(m[1]), lng: Number(m[2]) };
  }
  return null;
}

/** The admin's per-shop limit: a whole number from 0 (not allowed) to the maximum. */
export function cleanDealsLimit(v) {
  if (!(typeof v === "number" || (typeof v === "string" && v.trim() !== ""))) return null; // null / blank is not zero
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= DEALS_LIMIT_MAX ? n : null;
}

/** The choices for "how many products on one page" in the lari owner app, and where it starts. */
export const PAGE_SIZES = [3, 5, 10];
export const PAGE_SIZE_START = 5;

/** One page of a list. The page number is kept inside what exists, so removing the last product never leaves an empty page. */
export function pageSlice(list, page, size) {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const at = Math.min(pages, Math.max(1, Math.floor(page) || 1));
  return { items: list.slice((at - 1) * size, at * size), page: at, pages };
}

/** Straight-line distance in km between two points (good enough for "which shop is nearest"). */
export function distanceKm(a, b) {
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const fmtKm = (km) => (km == null ? "" : km < 1 ? `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km`);

/** One spelling for searching: small letters, digits as 0-9, and ज़ / ज़ (the same letter stored two ways) or ज without its dot as one ("सब्ज़ी" = "सब्जी"). */
export const searchText = (s) =>
  asciiDigits(String(s || "").normalize("NFC"))
    .replace(/[\u093c\u0abc]/g, "")
    .replace(/[\u2018\u2019\u02bc\u2032\u00b4`]/g, "'") // phone keyboards write "men’s", the shop may have typed "men's"
    .replace(/[\u2010-\u2015\u2212]/g, "-") // and "T‑shirt" with another kind of hyphen
    .toLowerCase();

// Punctuation and emoji stuck to the start or the end of a typed word ("tomato." "(tomato)" "tomato🍅"). Signs that are part of
// a name ("C++", "50%", "#1") are left alone.
const AROUND_WORD = /^[.,;:!?"'()[\]{}\u2026\u0964\p{Extended_Pictographic}\uFE0F\u200D]+|[.,;:!?"'()[\]{}\u2026\u0964\p{Extended_Pictographic}\uFE0F\u200D]+$/gu;

/** An English plural as the single word ("onions" -> "onion", "tomatoes" -> "tomato", "dresses" -> "dress"): it is the beginning of both, so shops that typed either are found. */
function single(w) {
  if (!/^[a-z]{4,}$/.test(w) || !w.endsWith("s") || w.endsWith("ss")) return w;
  return /(?:ss|sh|ch|x)es$/.test(w) || /^.{4,}oes$/.test(w) ? w.slice(0, -2) : w.slice(0, -1);
}

/**
 * The words to look for in what a customer typed: full stops and commas around a word are dropped, "500ml" is the number and
 * the unit, and emoji are left out. Something with no letter or number at all is looked for as typed.
 */
export function queryWords(q) {
  // A hyphen is a space: phones write a spoken "coca cola" as "Coca-Cola", and shops type it either way.
  const typed = searchText(q).split(/[\s-]+/).filter(Boolean);
  const words = typed.flatMap((w) => {
    const bare = w.replace(AROUND_WORD, "");
    const unit = /^(\d+(?:\.\d+)?)(\p{L}[\p{L}\p{M}]*)$/u.exec(bare);
    return unit ? [unit[1], unit[2]] : bare ? [bare] : [];
  });
  const out = words.length ? words : typed;
  return out.length ? out.map(single) : searchText(q).split(/\s+/).filter(Boolean); // (only signs, "--": looked for as they are, never "everything")
}

/** A text typed in the area box matches a shop if every word is found in its name, area, address or product names. */
export function matchesQuery(q, ...haystack) {
  const words = queryWords(q); // "१ किलो" and "1 किलो" are the same search
  if (!words.length) return true;
  const hay = searchText(haystack.flat().filter(Boolean).join(" "));
  return words.every((w) => hay.includes(w));
}


/** A shop's link as people forward it, with a full stop, bracket or space stuck to its end (or typed in capitals), as the link's own name. */
export const tidySlug = (v) => String(v || "").replace(/(?:%[0-9a-f]{2}|[^a-z0-9])+$/i, "").toLowerCase();
