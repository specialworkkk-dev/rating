import { randomBytes } from "node:crypto";
import { AD_FOLDER_ID } from "@/lib/ads";
import { bad } from "@/lib/http";
import { imageMatches } from "@/lib/imageSniff";
import { imageStore, putImage } from "@/lib/imageStore";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireApiPerm } from "@/lib/session";

export const dynamic = "force-dynamic";

const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX_BYTES = 1_500_000; // the browser shrinks the picture before uploading

/** Upload one banner picture. Returns { url }. It becomes part of a campaign when the campaign is saved; a picture that never does is swept away overnight. */
export async function POST(req) {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  if (!imageStore()) return bad("Picture uploads aren’t set up yet.", 503);
  const rl = await rateLimit(`adimage:${user.email}`, { limit: 60, windowMs: HOUR, failClosed: true });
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
    console.error("[ads] picture upload failed:", err?.message);
    return bad("Couldn’t upload the picture. Please try again.", 502);
  }
}
