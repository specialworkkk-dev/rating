import mongoose from "mongoose";
import { clearNearbyCache } from "@/lib/deals";
import { connectDB } from "@/lib/db";
import { cleanLocation, parseMapsPoint } from "@/lib/dealsCore";
import { bad, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

/**
 * The admin sets where a shop is (for a lari wala who can't do it from the phone).
 * Body: { place, area, address? } where `place` is a Google Maps link or "lat, lng"; or { lat, lng, area, address? }.
 */
export async function PUT(req, { params }) {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const body = await readJson(req);
  let input = body;
  if (typeof body.place === "string" && body.place.trim()) {
    const p = parseMapsPoint(body.place);
    if (!p) return bad("I couldn’t find the place in that. Paste the long Google Maps link (not the short maps.app.goo.gl one) or type it as 23.0300, 72.5200.");
    input = { ...body, ...p };
  }
  const c = cleanLocation(input);
  if (c.error) return bad(c.error);
  await connectDB();
  // Only for a shop that uses the products-only password link (a lari wala); regular shops set their own.
  if (!(await DealsAccess.exists({ _id: id, on: true }))) return bad("This is only for shops that use the products-only link. Switch the link on first.");
  const res = await Shop.updateOne({ _id: id }, { $set: { dealsLocation: c.data } });
  if (!res.matchedCount) return bad("Shop not found", 404);
  clearNearbyCache();
  return Response.json({ ok: true, location: c.data });
}
