import { randomBytes } from "node:crypto";
import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { imageMatches } from "@/lib/imageSniff";
import { deleteImage, imageStore, isShopOfferImage, putImage } from "@/lib/imageStore";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireShopOwner } from "@/lib/dealsAccess";
import Deal from "@/models/Deal";
import Shop from "@/models/Shop";

const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 1_500_000; // the browser shrinks photos before uploading

/** The owner uploads a product photo. Returns { url }. */
export async function POST(req) {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  if (!imageStore()) return bad("Photo uploads aren’t set up yet. You can still add the product without a photo.", 503);
  await connectDB();
  const shop = await Shop.findById(user.shopId).select("_id dealsLimit").lean();
  if (!shop || !(shop.dealsLimit > 0)) return bad("Products on discount aren’t switched on for your shop", 403);
  const rl = await rateLimit(`dealimg:${shop._id}`, { limit: 40, windowMs: HOUR });
  if (!rl.ok) return tooMany(rl.retryAfter);

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") return bad("Choose a photo");
  const ext = TYPES[file.type];
  if (!ext) return bad("Use a JPG, PNG or WebP photo");
  if (file.size > MAX_BYTES) return bad("That photo is too big. Try a smaller one.");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!imageMatches(bytes, file.type)) return bad("That file isn’t a real JPG, PNG or WebP photo");
  const key = `deals/${shop._id}/${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
  try {
    return Response.json({ url: await putImage(key, bytes, file.type, { immutable: true }) });
  } catch (err) {
    console.error("[deals] photo upload failed:", err?.message);
    return bad("Couldn’t upload the photo. Please try again.", 502);
  }
}

/** The owner drops a photo they haven't saved a product with yet. Photos of saved products are kept. */
export async function DELETE(req) {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  const { url } = await readJson(req);
  if (!isShopOfferImage(url, user.shopId, "deals")) return bad("Not one of your photos");
  await connectDB();
  if (await Deal.exists({ shopId: user.shopId, imageUrl: url })) return Response.json({ ok: true, kept: "used by a product" });
  await deleteImage(url);
  return Response.json({ ok: true });
}
