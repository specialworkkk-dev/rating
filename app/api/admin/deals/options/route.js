import { clearNearbyCache } from "@/lib/deals";
import { bad, readJson } from "@/lib/http";
import { getOpts, setOpt } from "@/lib/nearbyOpts";
import { OPT_KEYS } from "@/lib/nearbyOptsCore";
import { requireApiPerm } from "@/lib/session";

export const dynamic = "force-dynamic";

/** One of the optional new parts of the lari wala screen or the customer app, on or off (all off until turned on). Body: { key, on }. */
export async function PUT(req) {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  const body = await readJson(req);
  if (!Object.hasOwn(OPT_KEYS, body.key)) return bad("Unknown switch");
  if (typeof body.on !== "boolean") return bad("Say on or off");
  await setOpt(body.key, body.on, user.email);
  clearNearbyCache(); // the customer app's lists are cached: show the change within seconds
  return Response.json({ ok: true, opts: await getOpts() });
}
