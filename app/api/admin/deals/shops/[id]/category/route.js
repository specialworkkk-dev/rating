import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { categoriesFor } from "@/lib/dealsCore";
import { bad, hasKey, readJson } from "@/lib/http";
import { getOpts } from "@/lib/nearbyOpts";
import { requireApiPerm } from "@/lib/session";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

/**
 * The admin sets the usual category of a products-only (lari wala) shop's products: pre-selected when the vendor adds a product
 * (while the new lari screen is on). Body: { category } ("" removes it).
 */
export async function PUT(req, { params }) {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid shop id");
  const body = await readJson(req);
  if (!hasKey(body, "category")) return bad("Nothing to change"); // "" removes the category; a request that names none must not
  const category = String(body.category || "");
  const allowed = categoriesFor((await getOpts({ fresh: true })).newChips).map((c) => c.id); // Footwear / Bags / Jewellery only once the admin has switched the new chips on
  if (category && !allowed.includes(category)) return bad("Choose a category from the list, or leave it blank");
  await connectDB();
  if (!(await DealsAccess.exists({ _id: id, on: true }))) return bad("This is only for shops that use the products-only link. Switch the link on first.");
  const res = await Shop.updateOne({ _id: id }, category ? { $set: { dealsCat: category } } : { $unset: { dealsCat: "" } });
  if (!res.matchedCount) return bad("Shop not found", 404);
  return Response.json({ ok: true, category });
}
