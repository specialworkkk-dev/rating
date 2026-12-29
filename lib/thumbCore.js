// A small copy of a product photo, so lists don't download the big one. The owner's phone makes it at upload time.
// The photo's own name says whether there is one (no database field): "<name>-t.webp" has its small copy at "<name>-s.webp".
// Photos kept on Cloudinary are made small by their address instead, so older ones work too.
// Pure, so tests, the server and the browser can use it.

export const THUMB_PX = 400; // a list tile is about 180 px wide: this is sharp on a phone screen
export const THUMB_MARK = "-t"; // ends the name of a photo that has a small copy

const MARKED = /-t\.(webp|jpe?g|png)$/i;
const CLOUDINARY = /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//;

/** The small copy's place in the bucket, or null when this photo has none. */
export const thumbKey = (key) => (typeof key === "string" && MARKED.test(key) ? key.replace(MARKED, "-s.$1") : null);

/** Is this the small copy itself? */
export const isThumbKey = (key) => /-s\.(webp|jpe?g|png)$/i.test(String(key));

/** The address to use in a list, or null when there is only the photo itself. */
export function thumbUrl(url) {
  if (typeof url !== "string") return null;
  if (CLOUDINARY.test(url)) return url.replace("/image/upload/", `/image/upload/c_limit,w_${THUMB_PX},h_${THUMB_PX},q_auto,f_auto/`);
  return MARKED.test(url) ? url.replace(MARKED, "-s.$1") : null;
}
