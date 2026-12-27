import { randomBytes } from "node:crypto";
import { connectDB } from "@/lib/db";
import { AD_FOLDER_ID } from "@/lib/ads";
import { loadBoostShop } from "@/lib/boost";
import { requireShopOwner } from "@/lib/dealsAccess";
import { bad } from "@/lib/http";
import { imageMatches } from "@/lib/imageSniff";
import { imageStore, putImage } from "@/lib/imageStore";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 1_500_000; // the browser shrinks the picture before uploading

/** The owner uploads the picture for a banner boost. Returns { url }. It becomes the banner only when the booking is paid; one that never is gets swept away overnight. */
export async function POST(req) {
  const { user, error } = await requireShopOwner();
  if (error) return error;
  await connectDB();
  const shop = await loadBoostShop(user.shopId);
  if (!shop?.boostOn) return bad("Not found", 404);
  if (!imageStore()) return bad("Picture uploads aren’t set up yet.", 503);
  const rl = await rateLimit(`boostimg:${shop._id}`, { limit: 12, windowMs: HOUR, failClosed: true });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") return bad("Choose a picture");
  const ext = TYPES[file.type];
  if (!ext) return bad("Use a JPG, PNG or WebP picture");
  if (file.size > MAX_BYTES) return bad("That picture is too big. Try a smaller one.");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!imageMatches(bytes, file.type)) return bad("That file isn’t a real JPG, PNG or WebP picture");
  const key = `ads/${AD_FOLDER_ID}/${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
  try {
    return Response.json({ url: await putImage(key, bytes, file.type, { immutable: true }) });
  } catch (err) {
    console.error("[boost] picture upload failed:", err?.message);
    return bad("Couldn’t upload the picture. Please try again.", 502);
  }
}
