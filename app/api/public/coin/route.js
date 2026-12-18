import { coinSnapshot, corsHeaders, json, preflight } from "@/lib/coinPublic";
import { getCoinSettings } from "@/lib/coinSettings";

export const dynamic = "force-dynamic";

/** Public: live burn numbers for the RBT coin page. {enabled:false} until the admin turns it on. */
export async function GET(req) {
  const settings = await getCoinSettings();
  const cors = corsHeaders(req, settings, "GET, OPTIONS");
  if (!settings.enabled) return json({ enabled: false }, 200, { ...cors, "Cache-Control": "no-store" });
  return json(await coinSnapshot(settings), 200, { ...cors, "Cache-Control": "public, max-age=30, s-maxage=60" });
}

export async function OPTIONS(req) {
  return preflight(req, await getCoinSettings(), "GET, OPTIONS");
}
