// The signed rating QR for shops that have it switched on (Admin → shop → "Signed QR").
// The printed QR carries the shop's link plus a key only our server can make: ?k=<version>.<signature>.
// A rating that starts from a scan with a good key is "verified" and may count toward the RBT burn; a rating
// that starts from the plain link is still saved and shown to the owner, it just doesn't count.
// Replacing the QR (version + 1) makes every earlier print stop counting. Pure: the secret is passed in.
import { createHmac, timingSafeEqual } from "node:crypto";

const SHAPE = /^([1-9][0-9]{0,3})\.([A-Za-z0-9_-]{16})$/;

const sign = (secret, shopId, ver) => createHmac("sha256", `shop-qr|${secret}`).update(`${shopId}|${ver}`).digest("base64url").slice(0, 16);

/** The key for a shop's current QR, or null when there is no secret to sign with. */
export function qrKey(secret, shopId, ver) {
  if (!secret || !shopId || !Number.isInteger(ver) || ver < 1 || ver > 9999) return null;
  return `${ver}.${sign(secret, String(shopId), ver)}`;
}

/** Is `k` the genuine key for this shop's CURRENT QR? */
export function checkQrKey(secret, k, shopId, currentVer) {
  if (!secret || !shopId || typeof k !== "string") return false;
  const m = SHAPE.exec(k);
  if (!m || Number(m[1]) !== currentVer) return false;
  const want = Buffer.from(sign(secret, String(shopId), currentVer));
  const got = Buffer.from(m[2]);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** The link printed on the QR: the plain rating link, plus the key when the shop uses a signed QR. */
export function ratingQrUrl(origin, shop, secret) {
  const url = `${origin}/r/${shop.slug}`;
  if (!shop.qrSigned) return url;
  const k = qrKey(secret, shop._id, shop.qrVersion || 1);
  return k ? `${url}?k=${k}` : url;
}
