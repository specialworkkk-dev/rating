// Reading the shops around a point from the database, nearest first, a ring at a time, so nothing nearer is ever left out and no more is read
// than the list needs. Only what ordering needs is read here; the list then asks for the full record of the shops it will show.
import { boxAround, byDistance, CROWDED, inBox, nextStep, STEPS_CLOSE, STEPS_FAR, STEPS_WIDE, trustedKm } from "@/lib/dealsArea";
import { distanceKm } from "@/lib/dealsCore";
import Shop from "@/models/Shop";

const LIGHT = "name dealsLimit status trialEndsAt paidUntil dealsLocation.lat dealsLocation.lng"; // what `ok` (may it be listed) and the order need

const inside = (b) => ({ "dealsLocation.lat": { $gte: b.latMin, $lte: b.latMax }, "dealsLocation.lng": { $gte: b.lngMin, $lte: b.lngMax } });
const placed = (s, center) => ({ s, id: String(s._id), name: s.name, d: distanceKm(center, s.dealsLocation) });

/**
 * Yields lists of shops, each list farther out than the one before: [{ s: shop, id, name, d: km }], nearest first (then by name).
 * A square box reaches farther at its corners than at its sides, so from each box only the shops nearer than its sides are given out; the others
 * wait for the next box. `ok(shop)`: may it be listed. `corners`: give out the last box whole; without it the reach is a circle (the caller sees to the
 * rest). `far`: go on after the widest usual box.
 */
export async function* ringsOf(center, { ok, corners = true, far = false }) {
  let steps = far ? [...STEPS_WIDE, ...STEPS_FAR] : STEPS_WIDE;
  let crowded = null; // not known before the first box is read
  let inner = null; // what has been read already is not read again
  let waiting = [];
  let read = 0;
  const seen = new Set(); // a shop that moves while we are reading must not come twice
  for (let i = 0; i < steps.length; ) {
    const box = boxAround(center, steps[i]);
    const find = Shop.find({ dealsLimit: { $gt: 0 }, ...inside(box), ...(inner ? { $nor: [inside(inner)] } : {}) }).select(LIGHT);
    const found = await (crowded === null ? find.limit(CROWDED + 1) : find).lean();
    if (crowded === null && (crowded = found.length > CROWDED)) {
      steps = [...STEPS_CLOSE, ...steps]; // a very crowded place: begin with the streets right here
      continue;
    }
    inner = box;
    read += found.length;
    for (const s of found) {
      const id = String(s._id);
      if (seen.has(id)) continue;
      seen.add(id);
      if (ok(s)) waiting.push(placed(s, center));
    }
    const reach = corners && i === steps.length - 1 ? Infinity : trustedKm(center, steps[i]);
    yield waiting.filter((x) => x.d <= reach).sort(byDistance);
    waiting = waiting.filter((x) => x.d > reach);
    i = nextStep(i, steps.length, crowded ? CROWDED : read);
  }
}

/** These shops in the same form, nearest first. `within`: only those inside a box this many degrees around the point. */
export async function shopsByDistance(ids, center, { ok, within = null }) {
  const found = await Shop.find({ _id: { $in: ids }, dealsLimit: { $gt: 0 } }).select(LIGHT).lean();
  const box = within && boxAround(center, within);
  return found
    .filter((s) => ok(s) && (!box || inBox(box, s.dealsLocation)))
    .map((s) => placed(s, center))
    .sort(byDistance);
}
