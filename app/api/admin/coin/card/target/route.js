import { cleanChatTarget } from "@/lib/coinCards";
import { readCoinSettings, saveTgChat } from "@/lib/coinSettings";
import { bad, readJson } from "@/lib/http";
import { requireApiRole } from "@/lib/session";

/** Admin: save which Telegram channel cards are posted to. Body: { chat } ("@name", "t.me/name" or a numeric id; empty clears it). */
export async function PUT(req) {
  const { user, error } = await requireApiRole("admin");
  if (error) return error;
  const body = await readJson(req);
  const raw = typeof body.chat === "string" ? body.chat.trim() : "";
  const chat = raw ? cleanChatTarget(raw) : "";
  if (raw && !chat) return bad("Use the channel’s public name, like @ReviewBoosterRBT (or t.me/ReviewBoosterRBT)");
  await saveTgChat(chat, user.email);
  return Response.json({ ok: true, chat: (await readCoinSettings()).tgChat });
}
