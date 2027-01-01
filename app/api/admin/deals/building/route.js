import mongoose from "mongoose";
import { followShopMove } from "@/lib/boost";
import { planBuildingPin, readPoint } from "@/lib/buildingPin";
import { clearNearbyCache } from "@/lib/deals";
import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";
import Shop from "@/models/Shop";

const MAX = 100;

/**
 * "Same building": give many shops one pin at once (each keeps its own area, address, floor line and photos).
 * Body: { ids: [shopId…], place | { lat, lng }, area? }  → saves it and answers { updated, skipped, before, after } ("before" is what each changed shop had, so the page can undo; "after" what it has now).
 *   or  { restore: [{ id, loc }…] }  → puts each shop's location back exactly as it was (the undo; loc null = the shop had none).
 */
export async function PUT(req) {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const body = await readJson(req);
  await connectDB();

  if (Array.isArray(body.restore)) {
    if (body.restore.length === 0 || body.restore.length > MAX) return bad(`Between 1 and ${MAX} shops`);
    const ops = [];
    for (const p of body.restore) {
      if (!mongoose.isValidObjectId(p?.id)) return bad("Invalid shop id");
      const l = p.loc;
      if (l == null) {
        ops.push({ updateOne: { filter: { _id: p.id }, update: { $unset: { dealsLocation: "" } } } }); // the shop had no location before
        continue;
      }
      if (typeof l !== "object" || !Number.isFinite(l.lat) || !Number.isFinite(l.lng) || Math.abs(l.lat) > 90 || Math.abs(l.lng) > 180) return bad("That earlier pin isn’t valid");
      const area = typeof l.area === "string" ? l.area.slice(0, 60) : "";
      const address = typeof l.address === "string" ? l.address.slice(0, 160) : "";
      ops.push({ updateOne: { filter: { _id: p.id }, update: { $set: { dealsLocation: { lat: l.lat, lng: l.lng, ...(area ? { area } : {}), ...(address ? { address } : {}) } } } } });
    }
    await Shop.bulkWrite(ops);
    clearNearbyCache();
    for (const p of body.restore) if (p.loc) await followShopMove(p.id, { lat: p.loc.lat, lng: p.loc.lng }).catch((err) => console.error("[boost] move sync failed:", err?.message));
    return Response.json({ ok: true, updated: ops.length });
  }

  const ids = Array.isArray(body.ids) ? [...new Set(body.ids.map(String))] : [];
  if (ids.length === 0) return bad("Tick at least one shop");
  if (ids.length > MAX) return bad(`Tick at most ${MAX} shops at a time`);
  if (ids.some((i) => !mongoose.isValidObjectId(i))) return bad("Invalid shop id");
  const point = readPoint(body.place ?? { lat: body.lat, lng: body.lng });
  const found = await Shop.find({ _id: { $in: ids } }).select("name dealsLocation").lean();
  const shops = found.map((s) => ({ id: String(s._id), name: s.name, loc: Number.isFinite(s.dealsLocation?.lat) ? { lat: s.dealsLocation.lat, lng: s.dealsLocation.lng, area: s.dealsLocation.area || "", address: s.dealsLocation.address || "" } : null }));
  const plan = planBuildingPin(shops, point, typeof body.area === "string" ? body.area.replace(/\s+/g, " ").trim().slice(0, 60) : "");
  if (plan.error) return bad(plan.error);
  if (plan.updates.length) {
    await Shop.bulkWrite(plan.updates.map((u) => ({ updateOne: { filter: { _id: u.id }, update: { $set: { dealsLocation: u.location } } } })));
    clearNearbyCache();
    for (const u of plan.updates) await followShopMove(u.id, u.location).catch((err) => console.error("[boost] move sync failed:", err?.message));
  }
  const before = shops.filter((s) => plan.updates.some((u) => u.id === s.id)).map((s) => ({ id: s.id, loc: s.loc })); // loc null: it had no pin, so undo removes the one we gave it
  const after = plan.updates.map((u) => ({ id: u.id, loc: { lat: u.location.lat, lng: u.location.lng, area: u.location.area || "", address: u.location.address || "" } }));
  return Response.json({ ok: true, updated: plan.updates.length, moved: plan.updates.map((u) => ({ id: u.id, km: u.movedKm })), skipped: plan.skipped, before, after });
}
