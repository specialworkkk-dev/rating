import { connectDB } from "@/lib/db";
import { corsHeaders, DEVICE_RE, deviceKey, json, preflight } from "@/lib/coinPublic";
import { getCoinSettings } from "@/lib/coinSettings";
import { getClientIp, hashIp, ipGroup, HOUR, rateLimit } from "@/lib/rateLimit";
import CoinInterest from "@/models/CoinInterest";

export const dynamic = "force-dynamic";
const METHODS = "POST, OPTIONS";

/** Public: one answer per device ("join" or "not_join"). A new answer replaces the old one. */
export async function POST(req) {
  const settings = await getCoinSettings();
  const cors = { ...corsHeaders(req, settings, METHODS), "Cache-Control": "no-store" };
  if (!settings.enabled) return json({ error: "Not found" }, 404, cors);
  // A JSON content type makes browsers ask permission first (CORS), so other websites can't post for visitors.
  if (!(req.headers.get("content-type") || "").toLowerCase().startsWith("application/json")) return json({ error: "Bad request" }, 415, cors);
  const from = req.headers.get("origin");
  if (from && from !== settings.origin) return json({ error: "Not allowed" }, 403, cors);

  const ip = hashIp(ipGroup(getClientIp(req)));
  const rl = await rateLimit(`coin-join:${ip}`, { limit: 60, windowMs: HOUR });
  if (!rl.ok) return json({ error: "Too many tries. Please wait a bit." }, 429, { ...cors, "Retry-After": String(rl.retryAfter) });

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Bad request" }, 400, cors);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Bad request" }, 400, cors);
  const { choice, device } = body;
  if (choice !== "join" && choice !== "not_join") return json({ error: "Bad choice" }, 400, cors);
  if (typeof device !== "string" || !DEVICE_RE.test(device)) return json({ error: "Bad device" }, 400, cors);

  let name = "";
  if (body.name != null) {
    if (typeof body.name !== "string") return json({ error: "Bad name" }, 400, cors);
    name = body.name.trim();
    if (name.length > 40 || /[<>\u0000-\u001f\u007f]/.test(name)) return json({ error: "Bad name" }, 400, cors);
  }

  const who = deviceKey(device);
  const update = name ? { $set: { choice, name } } : { $set: { choice }, $unset: { name: 1 } };
  await connectDB();
  try {
    await CoinInterest.updateOne({ who }, { ...update, $setOnInsert: { telegramClicks: 0 } }, { upsert: true });
  } catch (err) {
    if (err?.code !== 11000) throw err; // two taps at the same moment: the second finds the record
    await CoinInterest.updateOne({ who }, update);
  }
  const out = { ok: true, choice };
  if (choice === "join" && settings.telegramUrl) out.telegramUrl = settings.telegramUrl;
  return json(out, 200, cors);
}

export async function OPTIONS(req) {
  return preflight(req, await getCoinSettings(), METHODS);
}
