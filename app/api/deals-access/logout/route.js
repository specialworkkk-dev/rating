import { clearAccessCookie, validSlug } from "@/lib/dealsAccess";
import { bad, readJson } from "@/lib/http";

/** Sign out of a shop's password link on this phone. Body: { slug }. */
export async function POST(req) {
  const { slug } = await readJson(req);
  if (!validSlug(slug)) return bad("Invalid shop");
  await clearAccessCookie(slug);
  return Response.json({ ok: true });
}
