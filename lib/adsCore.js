// Paid advertisement banners in the Nearby Deals app: the rules that don't need a database. Pure, so tests and the browser can use it.
import { distanceKm, endOfIstDay, istToday } from "./dealsCore.js";
import { cleanPhone, phoneDigits, waHref } from "./phone.js";

export const AD_MAX_SHOWN = 3; // the banner rotates at most this many ads
export const AD_TITLE_MAX = 60;
export const AD_TEXT_MAX = 120; // the ready-typed WhatsApp message
export const AD_LINK_MAX = 300;
export const AD_MAX_DAYS = 366;
export const AD_PRICE_MAX = 10_000_000;
export const AD_KINDS = ["view", "click"];
export const AD_TARGETS = ["shop", "call", "whatsapp", "link"];
export const AD_AREA_MAX_KM = 200;
export const AD_ID_RE = /^[a-f0-9]{24}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DAY_MS = 86_400_000;

const oneLine = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** A real "YYYY-MM-DD" day, or null. */
export const dayKey = (v) => (typeof v === "string" && DAY_RE.test(v) && endOfIstDay(v) ? v : null);

/** Days from a to b (both "YYYY-MM-DD"); b - a. */
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);

/** An https address with no login in it, or null. */
export function cleanLink(v) {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s || s.length > AD_LINK_MAX || /\s/.test(s)) return null;
  let u;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || !u.hostname.includes(".")) return null;
  return u.toString();
}

/**
 * Check what the admin typed for one campaign. `isImage(url)` says whether an address is one of our uploaded ad pictures.
 * Returns { data } or { error }. A campaign needs a name, an advertiser, a picture, a place to go, and its dates.
 */
export function cleanAd(input, { isImage = () => true, now = new Date() } = {}) {
  const b = input && typeof input === "object" ? input : {};
  const title = oneLine(b.title, AD_TITLE_MAX);
  if (!title) return { error: "Give the campaign a name (only you see it)" };
  const advertiser = oneLine(b.advertiser, AD_TITLE_MAX);
  if (!advertiser) return { error: "Add the advertiser’s name (it is read out to screen-reader users as the picture’s description)" };

  const img = {};
  for (const k of ["image", "imageHi", "imageGu"]) {
    const v = typeof b[k] === "string" ? b[k].trim() : "";
    if (v && !isImage(v)) return { error: "That picture isn’t one uploaded here. Upload it again." };
    img[k] = v;
  }
  if (!img.image) return { error: "Upload the banner picture (English is used for every language that has no picture of its own)" };

  const t = b.target && typeof b.target === "object" ? b.target : {};
  const kind = AD_TARGETS.includes(t.kind) ? t.kind : null;
  if (!kind) return { error: "Choose where a tap on the banner goes" };
  let target;
  if (kind === "shop") {
    const v = oneLine(t.value, 60).toLowerCase();
    if (!v || !SLUG.test(v)) return { error: "Enter the shop’s address name (the last part of its link, like sharma-sweets)" };
    target = { kind, value: v };
  } else if (kind === "link") {
    const v = cleanLink(t.value);
    if (!v) return { error: "The link must start with https:// and be a real address" };
    target = { kind, value: v };
  } else {
    const p = cleanPhone(t.value);
    if (p.error || !p.value) return { error: p.error || "Enter a phone number" };
    if (kind === "whatsapp" && phoneDigits(p.value).length < 10) return { error: "Enter a full number for WhatsApp" };
    target = { kind, value: p.value };
    if (kind === "whatsapp") target.text = oneLine(t.text, AD_TEXT_MAX);
  }

  const startsOn = dayKey(b.startsOn);
  const endsOn = dayKey(b.endsOn);
  if (!startsOn || !endsOn) return { error: "Choose the first and last day (real dates)" };
  if (endsOn < startsOn) return { error: "The last day can’t be before the first day" };
  if (daysBetween(startsOn, endsOn) + 1 > AD_MAX_DAYS) return { error: `A campaign can run for at most ${AD_MAX_DAYS} days` };

  let area = null;
  const a = b.area && typeof b.area === "object" ? b.area : null;
  const given = (v) => v !== "" && v != null;
  if (a && (given(a.lat) || given(a.lng) || given(a.km))) {
    // All three or none: an empty box must not become 0 (Number("") is 0).
    const lat = given(a.lat) ? Number(a.lat) : NaN;
    const lng = given(a.lng) ? Number(a.lng) : NaN;
    const km = given(a.km) ? Number(a.km) : NaN;
    if (![lat, lng, km].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { error: "For one area, give its latitude, longitude and radius, or clear all three" };
    if (km < 1 || km > AD_AREA_MAX_KM) return { error: `The area’s radius must be 1 to ${AD_AREA_MAX_KM} km` };
    area = { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5, km: Math.round(km * 10) / 10 };
  }

  let price = null;
  const priceText = b.price == null ? "" : String(b.price).replace(/[₹,\s]/g, "");
  if (priceText !== "") {
    price = Number(priceText);
    if (!Number.isFinite(price) || price < 0 || price > AD_PRICE_MAX) return { error: "The price is a number in rupees (₹0 to ₹1,00,00,000), or leave it blank" };
    price = Math.round(price * 100) / 100;
  }
  const paid = b.paid === true;
  const paused = b.paused === true;
  void now;
  return { data: { title, advertiser, ...img, target, startsOn, endsOn, area, price, paid, paused } };
}

/** Live, Scheduled, Ended or Paused (Paused wins), as of a day. */
export function adStatus(ad, today = istToday()) {
  if (ad.paused) return "paused";
  if (ad.endsOn < today) return "ended";
  if (ad.startsOn > today) return "scheduled";
  return "live";
}

/** Whether a campaign should be on the banner on this day (the master switch is checked by the caller). */
export const isLive = (ad, today = istToday()) => adStatus(ad, today) === "live";

/** Where a tap on the banner goes: { href, newTab }. The address is built here, so a stored value can never become a script. */
export function adHref(target) {
  if (!target) return null;
  if (target.kind === "shop") return SLUG.test(target.value || "") ? { href: `/nearby/shop/${target.value}`, newTab: false } : null;
  if (target.kind === "link") {
    const v = cleanLink(target.value);
    return v ? { href: v, newTab: true } : null;
  }
  if (target.kind === "call") return target.value ? { href: `tel:${String(target.value).replace(/[^\d+]/g, "")}`, newTab: false } : null;
  if (target.kind === "whatsapp") return target.value ? { href: waHref(target.value, target.text || ""), newTab: true } : null;
  return null;
}

/** What the app may know about a campaign: no price, no payment, no notes. `doc` is the stored campaign. */
export function publicAd(doc) {
  const h = adHref(doc.target);
  if (!h || !doc.image) return null;
  return {
    id: String(doc._id),
    img: { en: doc.image, hi: doc.imageHi || doc.image, gu: doc.imageGu || doc.image },
    alt: doc.advertiser,
    kind: doc.target.kind, // only so the banner can say "Call now" or "View shop"
    href: h.href,
    newTab: h.newTab,
    startsOn: doc.startsOn,
    endsOn: doc.endsOn,
    area: doc.area && Number.isFinite(doc.area.km) ? { lat: doc.area.lat, lng: doc.area.lng, km: doc.area.km } : null,
    order: doc.order || 0,
  };
}

/**
 * The ads to show a customer: running today, and (for an ad meant for one area) only when the phone's position is inside it.
 * A customer who hasn't shared their position never sees an area ad. At most AD_MAX_SHOWN, in the admin's order.
 */
export function adsFor(ads, { today = istToday(), loc = null } = {}) {
  const out = [];
  for (const a of ads || []) {
    if (!a || a.feature || a.startsOn > today || a.endsOn < today) continue; // a "featured shop" boost rides in the same list but is not a banner
    if (a.area && !(loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lng) && distanceKm(loc, a.area) <= a.area.km)) continue;
    out.push(a);
  }
  return out.sort((x, y) => (x.order || 0) - (y.order || 0)).slice(0, AD_MAX_SHOWN);
}

export const ctr = (views, clicks) => (views > 0 ? Math.round((clicks / views) * 1000) / 10 : 0);

/**
 * The shops paid to be shown first, for this customer: running today, and (for one area) only when the phone's position is inside it.
 * A customer who hasn't shared their position never sees an area boost. Returns [{ id, slug }] (the boost's id is what a view or tap is counted on),
 * one entry per shop, oldest booking first, at most `max`.
 */
export function featuredFor(ads, { today = istToday(), loc = null, max = 5 } = {}) {
  const out = [];
  const seen = new Set();
  for (const a of ads || []) {
    if (!a || !a.feature || seen.has(a.feature) || a.startsOn > today || a.endsOn < today) continue;
    if (a.area && !(loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lng) && distanceKm(loc, a.area) <= a.area.km)) continue;
    seen.add(a.feature);
    out.push({ id: a.id, slug: a.feature });
  }
  return out.slice(0, max);
}
