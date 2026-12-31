// Where our uploaded photos live in the bucket: <folder>/<24-hex id>/<file>. Pure, so a test can use it.
// The nightly sweep compares a photo's place in the bucket with the addresses still in use, so every folder it looks in must be listed here.

export const PHOTO_KEY = /^(?:offers|deals|shopfront|ads)\/[a-f0-9]{24}\/[^/]+$/;

/** A shop logo the admin uploaded (see app/api/admin/upload). Not swept: a logo goes when its shop does, or when it is replaced. */
export const LOGO_KEY = /^logos\/\d{10,16}-[a-f0-9]{8}\.(?:png|jpg|webp|svg)$/;

/** "deals/<shopId>/<name>" for one of our R2 photo URLs (whatever host it was stored under), else null. Every folder the sweep looks in must be listed (or its photos in use would look unused). */
export function bucketKey(url) {
  if (typeof url !== "string") return null;
  try {
    const p = decodeURIComponent(new URL(url).pathname).replace(/^\/+/, "");
    const i = p.search(/(?:^|\/)(?:offers|deals|shopfront|ads)\/[a-f0-9]{24}\/[^/]+$/);
    const k = i < 0 ? "" : p.slice(i).replace(/^\//, "");
    return PHOTO_KEY.test(k) ? k : null;
  } catch {
    return null;
  }
}
