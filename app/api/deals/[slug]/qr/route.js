import { bad } from "@/lib/http";
import { shopFromAccessCookie, validSlug } from "@/lib/dealsAccess";
import { posterResponse } from "@/lib/poster";
import { pauseReason } from "@/lib/shop";
import { ratingQrUrl } from "@/lib/shopQr";
import { siteUrl } from "@/lib/site";
import { ticketSecret } from "@/lib/ticketSecret";
import Shop from "@/models/Shop";

/**
 * The rating-QR poster for a shop that uses the products-only password link, only while the admin has switched
 * "QR page" on for that shop. The same poster the admin and a normal owner get; the owner can download it, nothing else.
 */
export async function GET(req, { params }) {
  const { slug } = await params;
  if (!validSlug(slug)) return bad("Not found", 404);
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return bad("Forbidden", 403);
  const access = await shopFromAccessCookie(slug);
  if (!access) return bad("Not signed in", 401);
  if (!access.qrPage) return bad("Not found", 404);
  const shop = await Shop.findById(access._id).lean();
  if (!shop) return bad("Shop not found", 404);
  if (pauseReason(shop)) return bad("This shop is paused", 403);
  return posterResponse(req, shop, ratingQrUrl(await siteUrl(), shop, ticketSecret()));
}
