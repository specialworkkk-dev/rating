import { bad, hasKey, readJson } from "@/lib/http";
import { imageMatches } from "@/lib/imageSniff";
import { getPosterBrand, resetPosterBrandLogo, savePosterBrandLogo, savePosterBrandText } from "@/lib/posterBrand";
import { BRAND_LOGO_MAX_BYTES } from "@/lib/posterBrandCore";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireApiPerm } from "@/lib/session";

export const dynamic = "force-dynamic";

const TYPES = ["image/jpeg", "image/png", "image/webp"];

async function guard(user) {
  const rl = await rateLimit(`posterbrand:${user.email}`, { limit: 60, windowMs: HOUR, failClosed: true });
  return rl.ok ? null : tooMany(rl.retryAfter);
}

/** The badge as the admin set it: the three lines, the logo and whether the logo is the admin's own. */
export async function GET() {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  const b = await getPosterBrand({ fresh: true });
  return Response.json({ text: b.text, raw: b.raw, logo: b.logo, custom: b.custom }, { headers: { "cache-control": "no-store" } });
}

/** Save the lines. Body: { text: { en, hi, gu } } (blank = the built-in line). */
export async function PUT(req) {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  const limited = await guard(user);
  if (limited) return limited;
  const body = await readJson(req);
  if (!hasKey(body, "text")) return bad("Nothing to change");
  const r = await savePosterBrandText(body.text, user.email);
  if (r.error) return bad(r.error);
  const b = await getPosterBrand({ fresh: true });
  return Response.json({ ok: true, text: b.text, raw: b.raw });
}

/** Upload a new logo (multipart, field "file"). */
export async function POST(req) {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  const limited = await guard(user);
  if (limited) return limited;
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || typeof file === "string") return bad("Choose a picture");
  if (!TYPES.includes(file.type)) return bad("Use a JPG, PNG or WebP picture");
  if (file.size > BRAND_LOGO_MAX_BYTES) return bad("That picture is too big. Try a smaller one.");
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!imageMatches(bytes, file.type)) return bad("That file isn’t a real JPG, PNG or WebP picture");
  const r = await savePosterBrandLogo(bytes, user.email);
  if (r.error) return bad(r.error);
  const b = await getPosterBrand({ fresh: true });
  return Response.json({ ok: true, logo: b.logo, custom: b.custom });
}

/** Go back to the Nearby Deals icon. */
export async function DELETE() {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  const limited = await guard(user);
  if (limited) return limited;
  await resetPosterBrandLogo(user.email);
  const b = await getPosterBrand({ fresh: true });
  return Response.json({ ok: true, logo: b.logo, custom: b.custom });
}
