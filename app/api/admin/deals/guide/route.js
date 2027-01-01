import { clearNearbyCache } from "@/lib/deals";
import { bad, readJson } from "@/lib/http";
import { getOpts, setWalkOn } from "@/lib/nearbyOpts";
import { requireApiPerm } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The switch of the walk preview in the Nearby Deals app (off until turned on). Body: { walk: boolean }. */
export async function PUT(req) {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  const body = await readJson(req);
  if (typeof body.walk !== "boolean") return bad("Say on or off");
  await setWalkOn(body.walk, user.email);
  clearNearbyCache();
  return Response.json({ ok: true, walk: (await getOpts({ fresh: true })).walk });
}
