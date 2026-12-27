// The "Nearby Deals" badge on posters: reading and saving the admin's logo and lines (the database side). Rules live in lib/posterBrandCore.js.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { connectDB } from "@/lib/db";
import { brandLines, cleanBrandText } from "@/lib/posterBrandCore";
import AppSetting from "@/models/AppSetting";

let defaultLogoPromise;
/** The Nearby Deals icon that ships with the app, as a data address. */
function defaultLogo() {
  defaultLogoPromise ??= readFile(join(process.cwd(), "assets/brand/nearby-logo.png"))
    .then((b) => `data:image/png;base64,${b.toString("base64")}`)
    .catch((err) => {
      defaultLogoPromise = undefined; // don't remember a failure: the next poster tries again
      throw err;
    });
  return defaultLogoPromise;
}

let memo = null; // { at, value }: the badge is read for every poster of a switched-on shop, so it is kept for a few seconds
const MEMO_MS = 10_000;

/**
 * What a poster needs to print the badge: { text: { en, hi, gu }, logo (data address), custom (true when the admin uploaded their own logo), key }.
 * `key` changes whenever the logo or a line changes (it goes into the poster cache key, so a stale poster is never served).
 */
export async function getPosterBrand({ fresh = false } = {}) {
  if (!fresh && memo && Date.now() - memo.at < MEMO_MS) return memo.value;
  await connectDB();
  const doc = await AppSetting.findById("posterbrand").select("pbText pbLogo pbChangedAt").lean();
  const text = brandLines(doc?.pbText);
  const logo = doc?.pbLogo || (await defaultLogo());
  const key = createHash("sha1").update(JSON.stringify([text, logo.length, logo.slice(-64)])).digest("hex").slice(0, 10);
  const value = { text, logo, custom: Boolean(doc?.pbLogo), key, raw: { en: doc?.pbText?.en || "", hi: doc?.pbText?.hi || "", gu: doc?.pbText?.gu || "" } };
  memo = { at: Date.now(), value };
  return value;
}

export const clearPosterBrandMemo = () => {
  memo = null;
};

/** Save the three lines (already checked by cleanBrandText). */
export async function savePosterBrandText(text, by) {
  const r = cleanBrandText(text);
  if (r.error) return { error: r.error };
  await connectDB();
  await AppSetting.updateOne({ _id: "posterbrand" }, { $set: { pbText: r.data, pbChangedAt: new Date(), pbChangedBy: by } }, { upsert: true });
  clearPosterBrandMemo();
  return { ok: true };
}

/** Keep an uploaded logo: shrunk to a 256-pixel square PNG with a clear background, so it is small and prints sharp. Returns { ok } or { error }. */
export async function savePosterBrandLogo(bytes, by) {
  let png;
  try {
    png = await sharp(bytes, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(256, 256, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png({ compressionLevel: 9 })
      .toBuffer();
  } catch {
    return { error: "That file isn’t a picture we can read. Use a JPG, PNG or WebP." };
  }
  if (png.length > 150_000) return { error: "That logo is too detailed. Use a simpler picture." };
  await connectDB();
  await AppSetting.updateOne({ _id: "posterbrand" }, { $set: { pbLogo: `data:image/png;base64,${png.toString("base64")}`, pbChangedAt: new Date(), pbChangedBy: by } }, { upsert: true });
  clearPosterBrandMemo();
  return { ok: true };
}

/** Go back to the Nearby Deals icon. */
export async function resetPosterBrandLogo(by) {
  await connectDB();
  await AppSetting.updateOne({ _id: "posterbrand" }, { $unset: { pbLogo: "" }, $set: { pbChangedAt: new Date(), pbChangedBy: by } }, { upsert: true });
  clearPosterBrandMemo();
}

/** A short marker for a shop's poster preview address: changes when the badge is switched on or off, or its logo or line is edited. */
export async function brandVersion(shop) {
  return shop?.brandRatingPoster ? (await getPosterBrand()).key : "n";
}
