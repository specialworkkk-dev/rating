import { corsHeaders, json, preflight } from "@/lib/coinPublic";
import { getCoinSettings } from "@/lib/coinSettings";

export const dynamic = "force-dynamic";

/**
 * Public and very light: the last celebration the admin played. The coin page
 * asks every ~15 s; the settings come from a cache that is cleared the moment
 * the admin clicks, so there is no database read per request.
 */
export async function GET(req) {
  const settings = await getCoinSettings();
  const cors = corsHeaders(req, settings, "GET, OPTIONS");
  if (!settings.enabled) return json({ enabled: false }, 200, { ...cors, "Cache-Control": "no-store" });
  return json({ enabled: true, now: new Date().toISOString(), celebration: settings.celebration }, 200, { ...cors, "Cache-Control": "public, max-age=5, s-maxage=5" });
}

export async function OPTIONS(req) {
  return preflight(req, await getCoinSettings(), "GET, OPTIONS");
}
