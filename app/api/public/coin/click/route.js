import { connectDB } from "@/lib/db";
import { corsHeaders, DEVICE_RE, deviceKey, json, preflight } from "@/lib/coinPublic";
import { getCoinSettings } from "@/lib/coinSettings";
import { getClientIp, hashIp, ipGroup, HOUR, rateLimit } from "@/lib/rateLimit";
import CoinInterest from "@/models/CoinInterest";

export const dynamic = "force-dynamic";
const METHODS = "POST, OPTIONS";

/** Public: counts a tap on the Telegram button (only for a device that chose "join"). */
export async function POST(req) {
  const settings = await getCoinSettings();
  const cors = { ...corsHeaders(req, settings, METHODS), "Cache-Control": "no-store" };
  if (!settings.enabled) return json({ error: "Not found" }, 404, cors);
  // A JSON content type makes browsers ask permission first (CORS), so other websites can't post for visitors.
  if (!(req.headers.get("content-type") || "").toLowerCase().startsWith("application/json")) return json({ error: "Bad request" }, 415, cors);
  const from = req.headers.get("origin");
  if (from && from !== settings.origin) return json({ error: "Not allowed" }, 403, cors);

  const ip = hashIp(ipGroup(getClientIp(req)));
  const rl = await rateLimit(`coin-click:${ip}`, { limit: 120, windowMs: HOUR });
  if (!rl.ok) return json({ error: "Too many tries. Please wait a bit." }, 429, { ...cors, "Retry-After": String(rl.retryAfter) });

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Bad request" }, 400, cors);
  }
  const device = body && typeof body === "object" ? body.device : null;
  if (typeof device !== "string" || !DEVICE_RE.test(device)) return json({ error: "Bad device" }, 400, cors);

  await connectDB();
  await CoinInterest.updateOne({ who: deviceKey(device), choice: "join" }, { $inc: { telegramClicks: 1 } });
  return json({ ok: true }, 200, cors);
}

export async function OPTIONS(req) {
  return preflight(req, await getCoinSettings(), METHODS);
}
