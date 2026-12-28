// "Same building": many shops stand at one place (a market, a mall, a housing society), and each owner's phone gives a slightly different
// pin from inside the building. The admin picks the shops and one pin; every picked shop gets that pin and keeps its own area, address,
// floor line and photos. Pure (no database), so the admin screen (to preview) and the server (to save) use the same rules.
import { cleanLocation, distanceKm, parseMapsPoint } from "./dealsCore.js";

export const BUILDING_MAX_SHOPS = 100;
/** A move longer than this is shown in red in the preview: most likely the wrong pin or the wrong shop ticked. */
export const FAR_MOVE_KM = 0.5;

/** The point the admin typed: a Google Maps link, "lat, lng", or { lat, lng }. Returns { lat, lng } or { error }. */
export function readPoint(input) {
  if (input && typeof input === "object" && (input.lat != null || input.lng != null)) return { lat: Number(input.lat), lng: Number(input.lng) };
  const p = parseMapsPoint(typeof input === "string" ? input : input?.place);
  return p || { error: "I couldn’t find the place in that. Paste the long Google Maps link (not the short maps.app.goo.gl one) or type it as 23.0300, 72.5200." };
}

/**
 * @param shops [{ id, name, loc: { lat, lng, area, address } | null }]  the shops the admin ticked
 * @param point { lat, lng }  the pin to give them
 * @param fallbackArea  used only for a shop that has no area yet
 * @returns {{ error } | { updates: [{ id, name, location, movedKm }], skipped: [{ id, name, why }] }}
 */
export function planBuildingPin(shops, point, fallbackArea = "") {
  if (!Array.isArray(shops) || shops.length === 0) return { error: "Tick at least one shop" };
  if (shops.length > BUILDING_MAX_SHOPS) return { error: `Tick at most ${BUILDING_MAX_SHOPS} shops at a time` };
  if (!point || point.error) return { error: point?.error || "Give the pin" };
  const updates = [];
  const skipped = [];
  for (const s of shops) {
    const area = s.loc?.area || fallbackArea;
    const c = cleanLocation({ lat: point.lat, lng: point.lng, area, address: s.loc?.address || "" });
    if (c.error) {
      // The same wrong pin would fail for every shop (outside India): say so once, not 30 times.
      if (/India/.test(c.error)) return { error: c.error };
      skipped.push({ id: s.id, name: s.name, why: "Has no area yet: type one in “Area for shops that have none”" });
      continue;
    }
    const moved = s.loc && Number.isFinite(s.loc.lat) && Number.isFinite(s.loc.lng) ? distanceKm({ lat: s.loc.lat, lng: s.loc.lng }, c.data) : null;
    updates.push({ id: s.id, name: s.name, location: c.data, movedKm: moved == null ? null : Math.round(moved * 1000) / 1000 });
  }
  return { updates, skipped };
}
