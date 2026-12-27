import { adminBoosts, boostSummary, getBoostSettings, saveBoostSettings } from "@/lib/boost";
import { bad, readJson } from "@/lib/http";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireApiPerm } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The settings, the figures and the bookings (?filter=attention|running|requested|approved|paid|rejected|cancelled|all, ?shop=<id>). */
export async function GET(req) {
  const { error } = await requireApiPerm("deals_billing");
  if (error) return error;
  const sp = new URL(req.url).searchParams;
  const [settings, summary, boosts] = await Promise.all([getBoostSettings({ fresh: true }), boostSummary(), adminBoosts({ filter: sp.get("filter") || "attention", shopId: sp.get("shop") })]);
  return Response.json({ ...settings, summary, boosts }, { headers: { "cache-control": "no-store" } });
}

/** Save the settings. Body: { cfg?: {...}, paused?: boolean }. */
export async function PUT(req) {
  const { user, error } = await requireApiPerm("deals_billing");
  if (error) return error;
  const rl = await rateLimit(`boostcfg:${user.email}`, { limit: 120, windowMs: HOUR, failClosed: true });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const body = await readJson(req);
  if (body.cfg === undefined && typeof body.paused !== "boolean") return bad("Nothing to save");
  const r = await saveBoostSettings({ cfg: body.cfg, paused: body.paused }, user.email);
  if (r.error) return bad(r.error);
  return Response.json(r);
}
