import { setAdsEnabled } from "@/lib/ads";
import { clearNearbyCache } from "@/lib/deals";
import { bad, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The master switch for every banner. Body: { on: true | false }. */
export async function PUT(req) {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  const { on } = await readJson(req);
  if (typeof on !== "boolean") return bad("Say on or off");
  await setAdsEnabled(on, user.email);
  clearNearbyCache();
  return Response.json({ ok: true, on });
}
