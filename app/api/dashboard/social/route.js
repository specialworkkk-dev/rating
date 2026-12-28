import { bad, hasKey, readJson } from "@/lib/http";
import { cleanSocialUrl } from "@/lib/socialLinks";
import { requireApiRole } from "@/lib/session";
import { clearShopCache } from "@/lib/shopCache";
import Shop from "@/models/Shop";

/** The owner sets the Instagram / Facebook links shown on offer pages. Empty removes one. */
export async function PATCH(req) {
  const { user, error } = await requireApiRole("owner");
  if (error) return error;
  const body = await readJson(req);
  if (!hasKey(body, "instagram", "facebook")) return bad("Nothing to change");
  const { instagram, facebook } = body;
  const ig = cleanSocialUrl(instagram, "instagram");
  if (ig.error) return bad(`Instagram: ${ig.error}`);
  const fb = cleanSocialUrl(facebook, "facebook");
  if (fb.error) return bad(`Facebook: ${fb.error}`);
  const shop = await Shop.findByIdAndUpdate(user.shopId, { $set: { instagramUrl: ig.value, facebookUrl: fb.value } }, { new: true })
    .select("slug instagramUrl facebookUrl")
    .lean();
  clearShopCache(shop.slug);
  return Response.json({ ok: true, instagram: shop.instagramUrl || "", facebook: shop.facebookUrl || "" });
}
