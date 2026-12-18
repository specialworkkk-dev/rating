import { bad, readJson } from "@/lib/http";
import { cleanOrigin, cleanTelegramUrl, readCoinSettings, saveCoinSettings } from "@/lib/coinSettings";
import { requireApiRole } from "@/lib/session";

/** Admin: save the coin page settings. Body: { enabled, telegramUrl, origin }. */
export async function PATCH(req) {
  const { user, error } = await requireApiRole("admin");
  if (error) return error;
  const body = await readJson(req);
  if (typeof body.enabled !== "boolean") return bad("enabled must be true or false");

  const rawTg = typeof body.telegramUrl === "string" ? body.telegramUrl.trim() : "";
  const rawOrigin = typeof body.origin === "string" ? body.origin.trim() : "";
  const telegramUrl = rawTg ? cleanTelegramUrl(rawTg) : "";
  const origin = rawOrigin ? cleanOrigin(rawOrigin) : "";
  if (rawTg && !telegramUrl) return bad("Telegram link must start with https://t.me/ or https://telegram.me/");
  if (rawOrigin && !origin) return bad("Coin site address must look like https://your-site.com (no path)");
  if (body.enabled && !origin) return bad("Add the coin site address before turning the page on");
  if (body.enabled && !telegramUrl) return bad("Add the Telegram link before turning the page on");

  await saveCoinSettings({ enabled: body.enabled, telegramUrl, origin }, user.email);
  return Response.json({ ok: true, settings: await readCoinSettings() });
}
