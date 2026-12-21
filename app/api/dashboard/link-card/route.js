import { bad, readJson } from "@/lib/http";
import { cleanLinkCard } from "@/lib/linkCardCore";
import { requireApiRole } from "@/lib/session";
import { clearShopCache } from "@/lib/shopCache";
import Shop from "@/models/Shop";
import ShopPage from "@/models/ShopPage";

/** The owner turns their optional link card on or off and picks its page, style and words. */
export async function PATCH(req) {
  const { user, error } = await requireApiRole("owner");
  if (error) return error;
  const shop = await Shop.findById(user.shopId).select("slug offersEnabled shopPageEnabled").lean();
  if (!shop) return bad("Shop not found", 404);
  const page = shop.shopPageEnabled ? await ShopPage.findOne({ shopId: shop._id }).select("published").lean() : null;
  const r = cleanLinkCard(await readJson(req), { offers: Boolean(shop.offersEnabled), shop: Boolean(page?.published) });
  if (r.error) return bad(r.error);
  await Shop.updateOne({ _id: shop._id }, { $set: { linkCard: r.value } });
  clearShopCache(shop.slug);
  return Response.json({ ok: true, linkCard: r.value });
}
