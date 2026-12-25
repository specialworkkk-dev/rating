import { clearNearbyCache } from "@/lib/deals";
import { bad, readJson } from "@/lib/http";
import { getGuideFlags, setGuideFlag } from "@/lib/nearbyGuide";
import { requireApiPerm } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The two switches of the walking help in the Nearby Deals app (both off until turned on). Body: { walk?: boolean, compass?: boolean }. */
export async function PUT(req) {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  const body = await readJson(req);
  const keys = ["walk", "compass"].filter((k) => k in body);
  if (!keys.length) return bad("Say which switch");
  for (const k of keys) if (typeof body[k] !== "boolean") return bad("Say on or off");
  for (const k of keys) await setGuideFlag(k, body[k], user.email);
  clearNearbyCache();
  return Response.json({ ok: true, ...(await getGuideFlags()) });
}
