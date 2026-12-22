import { randomBytes } from "node:crypto";
import { connectDB } from "@/lib/db";
import { clearNearbyCache } from "@/lib/deals";
import { requireShopOwner } from "@/lib/dealsAccess";
import { bad } from "@/lib/http";
import { imageMatches } from "@/lib/imageSniff";
import { deleteImage, imageStore, putImage } from "@/lib/imageStore";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import Shop from "@/models/Shop";

const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 2_000_000; // the browser shrinks the photo before uploading

/**
 * The owner (or the shop's password link) sets the photo of the shop front: customers see it on the shop page, so they
 * know which shop to walk into. Replaces the earlier one. Returns { url }.
 */
export async function POST(req) {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  if (!imageStore()) return bad("Photo uploads aren’t set up yet.", 503);
  await connectDB();
  const shop = await Shop.findById(user.shopId).select("_id dealsLimit dealsPhoto").lean();
  if (!shop || !(shop.dealsLimit > 0)) return bad("Products on discount aren’t switched on for your shop", 403);
  const rl = await rateLimit(`dealfront:${shop._id}`, { limit: 20, windowMs: HOUR });
  if (!rl.ok) return tooMany(rl.retryAfter);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") return bad("Choose a photo");
  const ext = TYPES[file.type];
  if (!ext) return bad("Use a JPG, PNG or WebP photo");
  if (file.size > MAX_BYTES) return bad("That photo is too big. Try a smaller one.");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!imageMatches(bytes, file.type)) return bad("That file isn’t a real JPG, PNG or WebP photo");
  const key = `shopfront/${shop._id}/${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
  let url;
  try {
    url = await putImage(key, bytes, file.type, { immutable: true });
  } catch (err) {
    console.error("[deals] shop photo upload failed:", err?.message);
    return bad("Couldn’t upload the photo. Please try again.", 502);
  }
  // Swap in one step and delete whatever was there at that moment, so two uploads at once can't leave a photo behind.
  const before = await Shop.findOneAndUpdate({ _id: shop._id }, { $set: { dealsPhoto: url } }, { new: false }).select("dealsPhoto").lean();
  clearNearbyCache();
  if (before?.dealsPhoto && before.dealsPhoto !== url) await deleteImage(before.dealsPhoto).catch(() => {}); // the one it replaces
  return Response.json({ url });
}
