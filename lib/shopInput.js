import { hasAgreedToTerms } from "./legal.js";
import { discountedShopPrice, holdDiscountPct, totalPrice } from "./pricing.js";
import { cleanPhone } from "./phone.js";
import { addMonthToKey } from "./dealsBillingCore.js";
import { addonLabels, PACK_IDS, SHOP_PAGE_DEFAULT_PRICE, WHEEL_DEFAULT_PRICE } from "./addons.js";
// Validation for admin shop create / edit payloads.
export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PLACE_ID_RE = /^[A-Za-z0-9_-]{10,300}$/;

export function slugify(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function parseDate(v) {
  if (v === null || v === "") return null;
  // A date typed in the admin's date box ("2026-12-31") means the END of that day in India, so a shop is not switched off in the morning of its last day.
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const d = new Date(`${v}T23:59:59.999+05:30`);
    return Number.isNaN(d.getTime()) ? undefined : d;
  }
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

/**
 * @param body   raw request JSON
 * @param partial  true for PATCH (only validate fields that are present)
 * @returns {{ data: object } | { error: string }}
 */
export function parseShopInput(body, { partial = false } = {}) {
  const data = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body, k);
  const str = (k) => (typeof body[k] === "string" ? body[k].trim() : "");

  if (!partial || has("name")) {
    const name = str("name");
    if (name.length < 2 || name.length > 80) return { error: "Shop name must be 2–80 characters" };
    data.name = name;
  }

  if (!partial || has("slug")) {
    const slug = str("slug").toLowerCase() || slugify(body.name);
    if (slug.length < 3 || slug.length > 60 || !SLUG_RE.test(slug)) {
      return { error: "Link name must be 3–60 lowercase letters, numbers and dashes" };
    }
    data.slug = slug;
  }

  if (has("googlePlaceId")) {
    const v = str("googlePlaceId");
    if (v && !PLACE_ID_RE.test(v)) return { error: "That doesn’t look like a Google Place ID" };
    data.googlePlaceId = v;
  }

  if (has("logoUrl")) {
    const v = str("logoUrl");
    if (v) {
      try {
        if (new URL(v).protocol !== "https:") throw new Error();
      } catch {
        return { error: "Logo URL must be an https:// link" };
      }
    }
    data.logoUrl = v;
  }

  if (has("alertEmail")) {
    const v = str("alertEmail").toLowerCase();
    if (v && !EMAIL_RE.test(v)) return { error: "Alert email is not valid" };
    data.alertEmail = v;
  }

  if (has("contactName")) {
    const v = str("contactName");
    if (v.length > 80) return { error: "Contact name can be at most 80 characters" };
    data.contactName = v;
  }
  for (const [k, label] of [["contactPhone", "Mobile number"], ["contactPhone2", "Second number"]]) {
    if (has(k)) {
      const r = cleanPhone(body[k]);
      if (r.error) return { error: `${label}: ${r.error}` };
      data[k] = r.value;
    }
  }
  if (has("publicPhone")) {
    const r = cleanPhone(body.publicPhone);
    if (r.error) return { error: `Shop phone: ${r.error}` };
    data.publicPhone = r.value;
  }
  if (has("contactNotes")) {
    const v = str("contactNotes");
    if (v.length > 500) return { error: "Notes can be at most 500 characters" };
    data.contactNotes = v;
  }

  if (has("status")) {
    if (!["trial", "active", "paused"].includes(body.status)) return { error: "Invalid status" };
    data.status = body.status;
  }

  if (has("monthlyPrice")) {
    const n = Number(body.monthlyPrice);
    if (!Number.isInteger(n) || n < 0 || n > 1_000_000) {
      return { error: "Monthly price must be a whole number of rupees (0 for free)" };
    }
    data.monthlyPrice = n;
  }

  if (has("offersEnabled")) {
    if (typeof body.offersEnabled !== "boolean") return { error: "offersEnabled must be true or false" };
    data.offersEnabled = body.offersEnabled;
  }
  if (has("hideBannerBrand")) {
    if (typeof body.hideBannerBrand !== "boolean") return { error: "hideBannerBrand must be true or false" };
    data.hideBannerBrand = body.hideBannerBrand;
  }
  if (has("offersPrice")) {
    const n = Number(body.offersPrice);
    if (!Number.isInteger(n) || n < 0 || n > 1_000_000) return { error: "Offers price must be a whole number of rupees (0 for free)" };
    data.offersPrice = n;
  }
  if (has("offersMonthlyLimit")) {
    const n = Number(body.offersMonthlyLimit);
    if (!Number.isInteger(n) || n < 1 || n > 100) return { error: "Offers per month must be between 1 and 100" };
    data.offersMonthlyLimit = n;
  }

  for (const k of ["shopPageEnabled", "wheelEnabled"]) {
    if (has(k)) {
      if (typeof body[k] !== "boolean") return { error: `${k} must be true or false` };
      data[k] = body[k];
    }
  }
  for (const k of ["shopPagePrice", "wheelPrice"]) {
    if (has(k)) {
      const n = Number(body[k]);
      if (!Number.isInteger(n) || n < 0 || n > 1_000_000) return { error: "Price must be a whole number of rupees (0 for free)" };
      data[k] = n;
    }
  }
  if (has("packs")) {
    if (!Array.isArray(body.packs) || body.packs.some((p) => !PACK_IDS.includes(p))) return { error: "Unknown template pack" };
    data.packs = [...new Set(body.packs)];
  }
  if (has("packsPrice")) {
    if (body.packsPrice === null || body.packsPrice === "") data.packsPrice = undefined;
    else {
      const n = Number(body.packsPrice);
      if (!Number.isInteger(n) || n < 0 || n > 1_000_000) return { error: "Packs price must be a whole number of rupees (0 for free)" };
      data.packsPrice = n;
    }
  }

  if (has("plan")) {
    if (!["basic", "premium"].includes(body.plan)) return { error: "Invalid plan" };
    data.plan = body.plan;
  }

  for (const k of ["trialEndsAt", "paidUntil"]) {
    if (has(k)) {
      const d = parseDate(body[k]);
      if (d === undefined) return { error: `Invalid date for ${k}` };
      data[k] = d;
    }
  }

  return { data };
}

export function isValidEmail(v) {
  return typeof v === "string" && EMAIL_RE.test(v.trim());
}

const indiaDay = (date) => new Date(new Date(date).getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
/** The last moment of that date's day in India: a plan is on for the whole of its last day, whatever hour it was bought. */
export const endOfPlanDay = (date) => new Date(`${indiaDay(date)}T23:59:59.999+05:30`);
/** Paid for `months` from `from`: to the end of the same day that many months on. */
export const paidUntilAfter = (from, months) => new Date(`${addMonthToKey(indiaDay(from), months)}T23:59:59.999+05:30`);

/** Add whole calendar months to a date. */
export function addMonths(date, months) {
  const d = new Date(date);
  const day = d.getDate();
  d.setMonth(d.getMonth() + months);
  if (d.getDate() < day) d.setDate(0); // e.g. 31 Jan + 1 month → 28/29 Feb
  return d;
}

/** Plain JSON-safe shape for the admin UI. `termsVersion`: the Terms version owners must have agreed to. */
export function adminShop(shop, owner, termsVersion = 1) {
  return {
    id: String(shop._id),
    name: shop.name,
    slug: shop.slug,
    logoUrl: shop.logoUrl || "",
    googlePlaceId: shop.googlePlaceId || "",
    alertEmail: shop.alertEmail || "",
    publicPhone: shop.publicPhone || "",
    contact: {
      name: shop.contactName || "",
      phone: shop.contactPhone || "",
      phone2: shop.contactPhone2 || "",
      notes: shop.contactNotes || "",
    },
    status: shop.status,
    plan: shop.plan,
    monthlyPrice: Number.isFinite(shop.monthlyPrice) ? shop.monthlyPrice : 499,
    offersEnabled: Boolean(shop.offersEnabled),
    hideBannerBrand: Boolean(shop.hideBannerBrand),
    shopPageEnabled: Boolean(shop.shopPageEnabled),
    shopPagePrice: Number.isFinite(shop.shopPagePrice) ? shop.shopPagePrice : SHOP_PAGE_DEFAULT_PRICE,
    wheelEnabled: Boolean(shop.wheelEnabled),
    wheelPrice: Number.isFinite(shop.wheelPrice) ? shop.wheelPrice : WHEEL_DEFAULT_PRICE,
    packs: Array.isArray(shop.packs) ? shop.packs.filter((p) => PACK_IDS.includes(p)) : [],
    packsPrice: Number.isFinite(shop.packsPrice) ? shop.packsPrice : null,
    addonLabels: addonLabels(shop),
    offersPrice: Number.isFinite(shop.offersPrice) ? shop.offersPrice : 199,
    offersMonthlyLimit: Number.isFinite(shop.offersMonthlyLimit) ? shop.offersMonthlyLimit : 8,
    // After the RBT-holder discount (on the base plan only). monthlyPrice above is the list price.
    totalPrice: totalPrice(shop),
    discountPct: holdDiscountPct(shop),
    discountedMonthlyPrice: discountedShopPrice(shop),
    tokenWallet: shop.tokenWallet || null,
    tokenBalance: Number.isFinite(shop.tokenBalance) ? shop.tokenBalance : null,
    tokenCheckedAt: shop.tokenCheckedAt ? new Date(shop.tokenCheckedAt).toISOString() : null,
    trialEndsAt: shop.trialEndsAt ? shop.trialEndsAt.toISOString() : null,
    paidUntil: shop.paidUntil ? shop.paidUntil.toISOString() : null,
    pausedFrom: shop.pausedFrom || null,
    createdAt: shop.createdAt ? shop.createdAt.toISOString() : null,
    rulesAcceptedAt: shop.rulesAcceptedAt ? shop.rulesAcceptedAt.toISOString() : null,
    rulesAcceptedVia: shop.rulesAcceptedVia || null,
    termsAgreed: hasAgreedToTerms(shop, termsVersion),
    termsAcceptedAt: shop.termsAcceptedAt ? shop.termsAcceptedAt.toISOString() : null,
    owner: owner ? { id: String(owner._id), name: owner.name || "", email: owner.email } : null,
  };
}
