// "Add a lari wala" in one step: what the admin types on the one-screen form, checked and turned into the shop, its fixed monthly price and
// its password link. Pure (no database), so tests can use it. The shop is made ACTIVE with no end date (a hand cart is not on the 15-day trial
// of a rating shop: that trial would silently take its products off the app after 15 days); what it pays is the fixed monthly price, tracked
// in Admin → Deals → Overdue like every other lari wala.
import { addMonthToKey, cleanDealsFee, cleanDueDay } from "./dealsBillingCore.js";
import { checkPassword } from "./dealsAccessCore.js";
import { cleanLocation, istToday, NOT_INDIA, NOT_INDIA_ADMIN, parseMapsPoint } from "./dealsCore.js";
import { cleanPhoneNative } from "./phone.js";
import { parseShopInput, slugify } from "./shopInput.js";

export const VENDOR_START_LIMIT = 5;

/**
 * @param body   { name, slug?, phone, contactName?, place?|lat+lng, area, address?, limit?, fee?, due?, password, helpPhone? }
 * @param opts   { today: "YYYY-MM-DD", randomDigits: () => "12345" }
 * @returns {{ error } | { shop, password, helpPhone }}  `shop` holds every field to save on the Shop.
 */
export function parseNewVendor(body, { today = istToday(), randomDigits = () => String(Math.floor(10000 + Math.random() * 90000)) } = {}) {
  const b = body && typeof body === "object" ? body : {};

  // The shop itself. A name in Hindi or Gujarati has no letters a link can be made of, so the link name falls back to a short number.
  const name = typeof b.name === "string" ? b.name.trim() : "";
  let slug = typeof b.slug === "string" ? b.slug.trim().toLowerCase() : "";
  if (!slug) slug = slugify(name);
  if (slug.length < 3) slug = `lari-${randomDigits()}`;
  const phone = cleanPhoneNative(b.phone);
  if (phone.error) return { error: `Vendor phone: ${phone.error}` };
  if (!phone.value) return { error: "Type the vendor’s phone number (customers call it, and you send the link there)" };
  const parsed = parseShopInput({
    name,
    slug,
    contactName: typeof b.contactName === "string" ? b.contactName : "",
    contactPhone: phone.value,
    publicPhone: phone.value,
    status: "active", // not the 15-day trial: see the top of this file
    monthlyPrice: 0, // the rating plan isn't used; the fixed monthly price below is what this vendor pays
  });
  if (parsed.error) return { error: parsed.error };

  // Where the shop is: a pasted Google Maps link, "lat, lng", or both numbers.
  let point = { lat: b.lat, lng: b.lng };
  if (typeof b.place === "string" && b.place.trim()) {
    const p = parseMapsPoint(b.place);
    if (!p) return { error: "I couldn’t find the place in that. Paste the long Google Maps link (not the short maps.app.goo.gl one) or type it as 23.0300, 72.5200." };
    point = p;
  }
  const loc = cleanLocation({ ...point, area: b.area, address: b.address });
  if (loc.error) return { error: loc.error === NOT_INDIA ? NOT_INDIA_ADMIN : loc.error };

  // How many products, and what the vendor pays.
  const limit = b.limit === "" || b.limit == null ? VENDOR_START_LIMIT : Number(b.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) return { error: "The product limit is a whole number from 1 to 50" };
  const fee = cleanDealsFee(b.fee);
  if (fee === undefined) return { error: "The monthly price is a number from ₹1 to ₹10,00,000, or leave it blank" };
  let due = cleanDueDay(b.due);
  if (due === undefined) return { error: "The due date must be a real date" };
  if (fee != null && !due) due = addMonthToKey(today); // a price needs a date: one month from today unless the admin chose another

  const password = typeof b.password === "string" ? b.password.trim() : "";
  const problem = checkPassword(password);
  if (problem) return { error: problem };
  const help = cleanPhoneNative(b.helpPhone);
  if (help.error) return { error: `Help phone: ${help.error}` };

  return {
    shop: { ...parsed.data, dealsLimit: limit, dealsLocation: loc.data, ...(fee != null ? { dealsFee: fee, dealsDue: due } : {}) },
    password,
    helpPhone: help.value || "",
  };
}
