import { CELEBRATION_IDS, MESSAGE_MAX, plainText, TITLE_MAX } from "@/lib/coinCelebrations";
import { readCoinSettings, saveCelebration } from "@/lib/coinSettings";
import { bad, readJson } from "@/lib/http";
import { requireApiRole } from "@/lib/session";

/** Admin: play a celebration on the public coin page. Body: { kind, title?, message? }. */
export async function POST(req) {
  const { error } = await requireApiRole("admin");
  if (error) return error;
  const body = await readJson(req);
  if (!CELEBRATION_IDS.includes(body.kind)) return bad("Unknown celebration");
  const title = plainText(body.title, TITLE_MAX);
  const message = plainText(body.message, MESSAGE_MAX);
  if (!title && !message) return bad("Write a title or a message to show with it");

  const settings = await readCoinSettings();
  if (!settings.enabled) return bad("Switch the coin page on first (Settings, below)");

  await saveCelebration({ kind: body.kind, title, message });
  return Response.json({ ok: true, celebration: (await readCoinSettings()).celebration });
}
