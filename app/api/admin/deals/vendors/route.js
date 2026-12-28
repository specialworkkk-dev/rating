import bcrypt from "bcryptjs";
import { clearAdminShops } from "@/lib/adminHome";
import { clearNearbyCache } from "@/lib/deals";
import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { parseNewVendor } from "@/lib/lariVendor";
import { requireApiAll } from "@/lib/session";
import { clearShopCache } from "@/lib/shopCache";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

/**
 * Add a lari wala (hand cart or small shop) in one step: the shop (active, no end date), its location, product limit and fixed monthly price,
 * and its password link switched on. Body: see parseNewVendor. Needs "shops_edit", "deals" and "plan": it starts the shop as active with no end date, which is a plan decision (the ordinary New shop form asks for the same).
 * Answer: { ok, id, slug, phone, helpPhone } (the phones as tidied, e.g. "+91 98765 43210"). The password is never sent back (the admin typed it and still has it on screen to send).
 */
export async function POST(req) {
  const { error } = await requireApiAll(["shops_edit", "deals", "plan"]);
  if (error) return error;
  const r = parseNewVendor(await readJson(req));
  if (r.error) return bad(r.error);
  await connectDB();

  let shop;
  try {
    shop = await Shop.create(r.shop);
  } catch (err) {
    if (err?.code === 11000) return bad("That link name is already taken. Change the link name and try again.", 409);
    throw err;
  }
  try {
    await DealsAccess.create({ _id: shop._id, on: true, hash: await bcrypt.hash(r.password, 10), ver: 1, setAt: new Date(), ...(r.helpPhone ? { helpPhone: r.helpPhone } : {}) });
  } catch (err) {
    await Shop.deleteOne({ _id: shop._id }); // never leave a shop without its link behind
    throw err;
  }
  clearShopCache(shop.slug);
  clearNearbyCache();
  await clearAdminShops();
  return Response.json({ ok: true, id: String(shop._id), slug: shop.slug, phone: shop.publicPhone || "", helpPhone: r.helpPhone }, { status: 201 });
}
