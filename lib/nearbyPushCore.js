// Automatic deal notifications for the Nearby Deals app: when they go out, who gets them, and what they say. Pure (no database), so tests can use it.
import { hoursStatus } from "./dealsHours.js";
import { distanceKm } from "./dealsCore.js";
import { notifyCategory } from "./vegCore.js";
import { bannerPath } from "./pushBannerCore.js";
import { soldToday } from "./todayCore.js";
import { walkUrl } from "./walkCore.js";

/** What a customer can ask for. `category`: the product type that topic is about. */
export const PUSH_TOPICS = [
  { id: "veg", emoji: "🥬", category: "vegetables", en: "Vegetables & fruit", hi: "सब्ज़ी और फल", gu: "શાકભાજી અને ફળ" },
  { id: "food", emoji: "🍲", category: "food", en: "Meals & snacks", hi: "खाना और नाश्ता", gu: "ખાણી-પીણી" },
];
export const TOPIC_IDS = PUSH_TOPICS.map((t) => t.id);

/**
 * The times of day (India time) a notification goes out, and the topic each is about. The schedule calls /api/cron/nearby-push?slot=<id> at that time.
 * A customer gets only the slots of the topics they chose, only when a shop near them is open with a matching deal, and at most DAILY_CAP a day.
 */
export const PUSH_SLOTS = [
  { id: "morning", time: "07:30", topic: "veg", titleKey: "veg" },
  { id: "breakfast", time: "08:45", topic: "food", titleKey: "breakfast" },
  { id: "lunch", time: "12:30", topic: "food", titleKey: "lunch" },
  { id: "dinner", time: "19:30", topic: "food", titleKey: "dinner" },
];
export const DAILY_CAP = 3;
export const NEAR_KM = 3; // only shops this close are used
export const LOCATION_FRESH_DAYS = 7; // a position older than this is not trusted ("near you" would be wrong)
export const CARRY_ON_MS = 90 * 60_000; // a slot with more phones than one call can reach is carried on by the next calls for this long: "lunch near you" makes no sense later
export const slotById = (id) => PUSH_SLOTS.find((s) => s.id === id) || null;

const TITLES = {
  en: { veg: "Fresh vegetables near you", breakfast: "Breakfast deals near you", lunch: "Lunch deals near you", dinner: "Dinner deals near you", more: "{n} shops near you have deals", off: "{n}% off", was: "was {p}", view: "View deal", dir: "Directions", ends: "Ends today", reminder: "Ending tonight", remindBody: "{name} at {shop} ends today" },
  hi: { veg: "आपके पास ताज़ी सब्ज़ियाँ", breakfast: "आपके पास नाश्ते के ऑफर", lunch: "आपके पास लंच के ऑफर", dinner: "आपके पास डिनर के ऑफर", more: "आपके पास {n} दुकानों में ऑफर हैं", off: "{n}% छूट", was: "पहले {p}", view: "ऑफर देखें", dir: "रास्ता", ends: "आज खत्म", reminder: "आज रात खत्म", remindBody: "{shop} में {name} आज खत्म हो रहा है" },
  gu: { veg: "તમારી નજીક તાજા શાકભાજી", breakfast: "તમારી નજીક નાસ્તાના ઑફર", lunch: "તમારી નજીક લંચના ઑફર", dinner: "તમારી નજીક ડિનરના ઑફર", more: "તમારી નજીકની {n} દુકાનોમાં ઑફર છે", off: "{n}% છૂટ", was: "પહેલા {p}", view: "ઑફર જુઓ", dir: "રસ્તો", ends: "આજે પૂરું", reminder: "આજ રાત્રે પૂરું", remindBody: "{shop} માં {name} આજે પૂરું થાય છે" },
};
const clipText = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const L = (lang) => TITLES[lang] || TITLES.en;
const fill = (text, vars) => Object.entries(vars).reduce((t, [k, v]) => t.replaceAll(`{${k}}`, String(v)), text);
const inr = (n) => (n == null ? "" : `₹${Number(n).toLocaleString("en-IN")}`);
const distText = (km, lang) => {
  const unit = { en: ["m", "km"], hi: ["मी.", "कि.मी."], gu: ["મી.", "કિ.મી."] }[lang] || ["m", "km"];
  return km < 1 ? `${Math.max(50, Math.round((km * 1000) / 50) * 50)} ${unit[0]}` : `${km.toFixed(1)} ${unit[1]}`;
};

/** A small whole number from text (so the same customer gets the same pick all day, but a different shop on another day). */
export function stableIndex(text, mod) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return mod > 0 ? (h >>> 0) % mod : 0;
}

/**
 * Pick the shop and product for one customer: shops within NEAR_KM that are open now (or have no hours) and have a live product of
 * the slot's type. The nearest three take turns (by customer and day), so one shop doesn't always win. Returns null when nothing fits.
 * `shops`: cards with lat, lng, name, slug, hours, deals; `at`: { lat, lng }.
 */
export function pickForSlot({ shops, at, category, seed, now = new Date() }) {
  const found = [];
  for (const s of shops || []) {
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng)) continue;
    const km = distanceKm(at, s);
    if (km > NEAR_KM) continue;
    if (hoursStatus(s.hours, now)?.open === false) continue;
    const deals = (s.deals || []).filter((d) => notifyCategory(d, s.veg) === category && new Date(d.endsAt).getTime() >= now.getTime() && !soldToday(d, now));
    if (!deals.length) continue;
    found.push({ shop: s, km, deals });
  }
  if (!found.length) return null;
  found.sort((a, b) => a.km - b.km || a.shop.name.localeCompare(b.shop.name));
  const top = found.slice(0, 3);
  const chosen = top[stableIndex(seed, top.length)];
  const deal = [...chosen.deals].sort((a, b) => (b.percent || 0) - (a.percent || 0) || new Date(a.endsAt) - new Date(b.endsAt))[0];
  return { shop: chosen.shop, km: chosen.km, deal, shopsNear: found.length };
}

/**
 * Why nobody got a notification: "noShop" (no shop within the range), "closed" (every shop near is closed at this time, or on its weekly off day)
 * or "noDeal" (open shops near, but none has a live deal of this kind). Used only to tell the admin, never to decide who is sent what.
 */
export function whyNoPick({ shops, at, category, now = new Date() }) {
  let near = 0;
  let open = 0;
  for (const s of shops || []) {
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng) || distanceKm(at, s) > NEAR_KM) continue;
    near += 1;
    if (hoursStatus(s.hours, now)?.open !== false) open += 1;
  }
  return near === 0 ? "noShop" : open === 0 ? "closed" : "noDeal";
}

/** The notification: { title, body, url, tag, image, icon } in the customer's language. */
export function buildMessage({ lang, slot, pick, day }) {
  const T = L(lang);
  const topic = PUSH_TOPICS.find((t) => t.id === slot.topic);
  const { shop, km, deal, shopsNear } = pick;
  const emoji = topic?.emoji || "🏷️";
  const kind = T[slot.titleKey] || T.lunch;
  const price = deal.newPrice != null ? inr(deal.newPrice) : "";
  const was = price && deal.oldPrice != null && deal.oldPrice > deal.newPrice ? ` (${fill(T.was, { p: inr(deal.oldPrice) })})` : "";
  const ends = new Date(deal.endsAt).getTime() - Date.now() < 24 * 3600e3 ? ` · ${T.ends}` : "";
  const hasOff = Number.isFinite(deal.percent) && deal.percent >= 1;
  // With a discount, the discount and the product lead (the first thing read); without one, the kind of deal does, as before.
  const title = hasOff ? clipText(`${emoji} ${fill(T.off, { n: deal.percent })} · ${deal.name}`, 52) : `${emoji} ${kind}`;
  const lines = hasOff
    ? [kind, `${shop.name} · ${distText(km, lang)}`, `${price}${was}${ends}`.trim() || deal.name]
    : [`${shop.name} · ${distText(km, lang)}`, `${deal.name}${price ? ` ${price}` : ""}${ends}`];
  if (shopsNear > 1) lines.push(fill(T.more, { n: shopsNear }));
  return {
    title,
    body: lines.join("\n"),
    url: `/nearby/shop/${shop.slug}?src=push`,
    tag: `nb-${slot.id}-${day}`,
    image: bannerPath(deal) || deal.imageUrl || undefined,
    icon: shop.logoUrl || "/icon.png",
    actions: [{ action: "view", title: T.view }, ...(Number.isFinite(shop.lat) && Number.isFinite(shop.lng) ? [{ action: "dir", title: T.dir }] : [])],
    dir: Number.isFinite(shop.lat) && Number.isFinite(shop.lng) ? walkUrl(shop.lat, shop.lng) : undefined,
  };
}

/** "Remind me": the notification an hour before a product ends. */
export function buildReminder({ lang, deal, shop }) {
  const T = L(lang);
  return {
    title: `⏰ ${T.reminder}`,
    body: fill(T.remindBody, { name: deal.name, shop: shop.name }),
    url: `/nearby/shop/${shop.slug}?src=remind`,
    tag: `nb-remind-${deal.id}`,
    image: bannerPath(deal) || deal.imageUrl || undefined,
    icon: shop.logoUrl || "/icon.png",
    actions: [{ action: "view", title: T.view }, ...(Number.isFinite(shop.lat) && Number.isFinite(shop.lng) ? [{ action: "dir", title: T.dir }] : [])],
    dir: Number.isFinite(shop.lat) && Number.isFinite(shop.lng) ? walkUrl(shop.lat, shop.lng) : undefined,
  };
}

/**
 * When to remind about a product that ends at the end of `endsAt`'s day: 5 PM that day (people can still go), or if that has passed,
 * soon from now (never after it ends). Returns a Date, or null when it has already ended / is about to.
 */
export function reminderTime(endsAt, now = new Date()) {
  const end = new Date(endsAt).getTime();
  if (!(end > now.getTime() + 20 * 60e3)) return null;
  const day = new Date(end + 5.5 * 3600e3).toISOString().slice(0, 10);
  const five = new Date(`${day}T17:00:00+05:30`).getTime();
  const at = five > now.getTime() + 5 * 60e3 ? five : now.getTime() + 5 * 60e3;
  return at < end - 10 * 60e3 ? new Date(at) : null;
}

/**
 * A reminder that is due: say it now, move it, or drop it. The reminder says "ends today", so it is only sent when the product really ends today
 * (India time). If the owner has since kept it longer (Update / Keep for tomorrow), the reminder moves to 5 PM on the new last day instead.
 * Returns "send", "skip", or { at: Date }.
 */
export function reminderAction(endsAt, now = new Date()) {
  const end = new Date(endsAt).getTime();
  if (!(end > now.getTime())) return "skip";
  const day = (t) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);
  if (day(end) === day(now.getTime())) return "send";
  const at = reminderTime(endsAt, now);
  return at ? { at } : "skip";
}

/** Check what a customer sent when they turned alerts on: topics (may be empty: reminders only) and a rough position (optional). */
export function cleanPushInput(b) {
  const o = b && typeof b === "object" ? b : {};
  const topics = Array.isArray(o.topics) ? [...new Set(o.topics.filter((t) => TOPIC_IDS.includes(t)))] : [];
  const lat = Number(o.lat);
  const lng = Number(o.lng);
  const hasLoc = o.lat != null && o.lng != null && o.lat !== "" && o.lng !== "" && Number.isFinite(lat) && Number.isFinite(lng) && lat >= 6 && lat <= 37.6 && lng >= 68 && lng <= 97.5;
  return { topics, loc: hasLoc ? { lat: Math.round(lat * 1e3) / 1e3, lng: Math.round(lng * 1e3) / 1e3 } : null, lang: ["en", "hi", "gu"].includes(o.lang) ? o.lang : "en" };
}
