// Nearby Deals: the owner changes a product he already listed (new price, longer run) or puts an ended one back.
// Pure (no database), so tests can use it. Days are India calendar days written "YYYY-MM-DD".
import { addDays, dayDiff } from "./dealsBillingCore.js";
import { DEAL_CATEGORY_IDS, endOfIstDay, istToday, workOutPrices } from "./dealsCore.js";

const DAY_MS = 86_400_000;

/** The new last day the owner chose: { endsAt } or { error }. */
function lastDay(value, now, maxDays) {
  const endsOn = typeof value === "string" ? value.trim() : "";
  const endsAt = endOfIstDay(endsOn);
  if (!endsAt) return { error: "Choose the last day of the discount" };
  if (endsOn < istToday(now)) return { error: "The last day can't be in the past" };
  if (endsOn > istToday(new Date(now.getTime() + (maxDays - 1) * DAY_MS))) return { error: `A product can stay listed for at most ${maxDays} day${maxDays === 1 ? "" : "s"}. You can update it again later.` };
  return { endsAt };
}

/**
 * The one-tap "Keep for tomorrow" / "Put back": only the last day is sent. The prices and product type stay as stored,
 * so a screen that is out of date (a second phone) can't write its old prices back.
 */
export function cleanKeep(input, now = new Date(), maxDays = 60) {
  const last = lastDay(input?.endsOn, now, maxDays);
  return last.error ? last : { data: { endsAt: last.endsAt } };
}

/**
 * Check what the owner typed when updating a product: the prices (same rules as when adding) and the last day.
 * The name and photo are not changed here. The category (product type) can be: left out = unchanged, "" = cleared, or one from the list.
 * Returns { data: { oldPrice, newPrice, percent, endsAt, category? }, clearCategory? } or { error }.
 */
export function cleanUpdate(input, now = new Date(), maxDays = 60) {
  const b = input && typeof input === "object" ? input : {};
  const prices = workOutPrices(b);
  if (prices.error) return { error: prices.error };
  const last = lastDay(b.endsOn, now, maxDays);
  if (last.error) return last;
  const data = { oldPrice: prices.oldPrice, newPrice: prices.newPrice, percent: prices.percent, endsAt: last.endsAt };
  if (b.category === undefined) return { data };
  const category = b.category == null ? "" : b.category;
  if (category === "") return { data, clearCategory: true };
  if (!DEAL_CATEGORY_IDS.includes(category)) return { error: "Choose a category from the list, or leave it blank" };
  return { data: { ...data, category } };
}

/**
 * What to do with the billing record (DealListing) when a product is updated.
 * `listing`: the product's record { price, from, to } or null; `live`: it was still showing; `price`: the shop's rupees per product per day now;
 * `endsOn`: the new last day; `hidden`: the admin has hidden it. Days already shown keep their price, so:
 *  - live, same price: just move the last day            → { set: { to } }
 *  - live, price changed since, longer run: a second record covers only the extra days → { set?, create }
 *  - ended (put back), or no record: a new record from today → { create }
 * `create` is { from, to, price, hides } (a new record; the caller gives it its own id).
 */
export function listingPlan({ listing, live, price, endsOn, hidden = false, now = new Date() }) {
  const today = istToday(now);
  const hides = (from) => (hidden ? [{ from, to: null }] : []);
  if (live && listing) {
    if (endsOn <= listing.to || listing.price === price) return { set: { to: endsOn } };
    const from = addDays(listing.to, 1);
    return { create: { from, to: endsOn, price, hides: hides(from) } };
  }
  return { create: { from: today, to: endsOn, price, hides: hides(today) } };
}

/** The days a product will newly be charged for by this update (for the cost preview). */
export function extraDays({ live, currentEnd, endsOn, today }) {
  if (!live) return dayDiff(today, endsOn) + 1;
  return Math.max(0, dayDiff(currentEnd, endsOn));
}
