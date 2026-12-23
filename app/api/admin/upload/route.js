import { randomBytes } from "node:crypto";
import { bad } from "@/lib/http";
import { imageMatches } from "@/lib/imageSniff";
import { imageStore, putImage } from "@/lib/imageStore";
import { requireApiPerm } from "@/lib/session";

const MAX_BYTES = 2 * 1024 * 1024;
const TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/svg+xml": "svg" };

/** The admin uploads a shop logo. Stored wherever photos are kept (Cloudflare R2, or Cloudinary if that is what is set up). Returns { url }. */
export async function POST(req) {
  const { error } = await requireApiPerm("shops_edit");
  if (error) return error;

  if (!imageStore()) {
    return bad("Logo upload isn’t set up yet (no photo storage keys on the server). Paste a logo URL instead.", 503);
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") return bad("No file uploaded");
  const ext = TYPES[file.type];
  if (!ext) return bad("Logo must be PNG, JPG, WebP or SVG");
  if (file.size > MAX_BYTES) return bad("Logo must be under 2 MB");

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!imageMatches(bytes, file.type)) return bad("That file isn’t a real PNG, JPG, WebP or SVG picture");

  // Logos live in their own folder, so the nightly clean-up of unused offer photos can never touch them.
  const key = `logos/${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
  try {
    return Response.json({ url: await putImage(key, bytes, file.type, { immutable: true }) });
  } catch (err) {
    console.error("[upload] logo failed:", err?.message);
    return bad("Upload failed. Please try again.", 502);
  }
}
