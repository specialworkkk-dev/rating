// The big picture on a deal notification (the product photo with the discount and price on it): the rules that don't need a database.
// Pure (no framework), so `npm test` can run it. The picture itself is drawn by app/api/nearby/pushimg/[id]/route.jsx.
import { drawable } from "./linkCardCore.js";

export const BANNER_W = 1024;
export const BANNER_H = 512; // 2 to 1: the shape Android and desktop Chrome show a notification picture in
export const BANNER_ID_RE = /^[a-f0-9]{24}$/;

const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const money = (n) => (Number.isFinite(Number(n)) && n !== null && n !== "" ? Math.round(Number(n) * 100) / 100 : null);
const FNV = (str) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(36);
};

/** Changes whenever the product's discount, price or photo changes, so a phone never gets a stale picture from the cache. */
export const bannerVersion = (d) => FNV([d?.percent ?? "", d?.newPrice ?? "", d?.oldPrice ?? "", d?.imageUrl ?? ""].join("|"));

/** The address of a product's notification picture, or null when the product has no id. */
export const bannerPath = (d) => (d?.id && BANNER_ID_RE.test(String(d.id)) ? `/api/nearby/pushimg/${d.id}?v=${bannerVersion(d)}` : null);

/**
 * What goes on the picture. The picture's own font has Latin letters, digits and ₹ only, so a name or shop written in another script is
 * left off it (the notification's own title and text still carry it).
 */
export function bannerFacts(deal, shopName = "") {
  const percent = Number.isFinite(Number(deal?.percent)) && deal.percent >= 1 && deal.percent <= 100 ? Math.round(deal.percent) : null;
  const price = money(deal?.newPrice);
  const was = money(deal?.oldPrice);
  const name = typeof deal?.name === "string" ? deal.name.replace(/\s+/g, " ").trim() : "";
  const shop = typeof shopName === "string" ? shopName.replace(/\s+/g, " ").trim() : "";
  return {
    percent,
    price,
    was: price != null && was != null && was > price ? was : null,
    name: drawable(name) ? clip(name, 42) : "",
    shop: drawable(shop) ? clip(shop, 30) : "",
  };
}

/** ₹1,299 */
export const rs = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
