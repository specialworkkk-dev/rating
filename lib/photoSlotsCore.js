// Product-photo slots: how many product photos a shop may keep stored at the same time. Pure rules (no database), so tests and the browser can use them.
// A slot is one stored product photo. Deleting a product frees its slot at once; putting an earlier photo on another product costs no new slot.
// The whole thing is off until the admin switches it on (Admin → Deals).

export const SLOTS_DEFAULT = 50; // used when the admin has not set a number
export const SLOTS_MAX = 500;
export const SLOTS_DAILY_UPLOADS = 100; // while slots are on, one shop can upload at most this many new product photos a day (a guard against scripts)

/** The admin's number typed in a box: blank = null (use the default), a whole number 1..SLOTS_MAX = that number, anything else = undefined (not valid). */
export function cleanSlots(v) {
  if (v === null || v === undefined || (typeof v === "string" && v.trim() === "")) return null;
  if (typeof v !== "number" && typeof v !== "string") return undefined;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= SLOTS_MAX ? n : undefined;
}

/** { on, limit } for a shop: `shared` is { slotsOn, slots } from the admin's shared rules, `shopSlots` the shop's own number (or null). */
export function slotRules(shopSlots, shared) {
  const on = Boolean(shared?.slotsOn);
  const limit = Number.isInteger(shopSlots) && shopSlots > 0 ? shopSlots : Number.isInteger(shared?.slots) && shared.slots > 0 ? shared.slots : SLOTS_DEFAULT;
  return { on, limit };
}

/** The distinct, non-empty photo addresses among products. */
export function distinctPhotos(urls) {
  return [...new Set((urls || []).filter((u) => typeof u === "string" && u))];
}

/**
 * May this product be saved with `imageUrl`? A photo the shop already stores (on any product) needs no new slot.
 * `stored` = the shop's distinct stored photos. Always yes while slots are off or when there is no photo.
 */
export function canStorePhoto({ on, limit }, stored, imageUrl) {
  if (!on || !imageUrl) return true;
  const have = distinctPhotos(stored);
  return have.includes(imageUrl) || have.length < limit;
}

/** May the shop upload one more NEW photo file right now? */
export function canUploadMore({ on, limit }, stored) {
  return !on || distinctPhotos(stored).length < limit;
}
