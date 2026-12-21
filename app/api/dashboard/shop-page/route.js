import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { requireApiRole } from "@/lib/session";
import { clearShopCache } from "@/lib/shopCache";
import { cleanShopPage, refreshShopPage } from "@/lib/shopPage";
import Shop from "@/models/Shop";
import ShopPage from "@/models/ShopPage";

/** The owner saves their whole Shop page (menu and info). Only for shops that have the add-on. */
export async function PUT(req) {
  const { user, error } = await requireApiRole("owner");
  if (error) return error;
  await connectDB();
  const shop = await Shop.findById(user.shopId).select("slug shopPageEnabled").lean();
  if (!shop) return bad("Shop not found", 404);
  if (!shop.shopPageEnabled) return bad("The Shop page isn’t switched on for your shop", 403);
  const data = cleanShopPage(await readJson(req));
  await ShopPage.updateOne({ shopId: shop._id }, { $set: data }, { upsert: true });
  refreshShopPage(shop.slug);
  clearShopCache(shop.slug); // the link card checks whether the page is published
  return Response.json({ ok: true, page: data });
}
