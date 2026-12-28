import { cleanChatTarget } from "@/lib/coinCards";
import { readCoinSettings, saveTgChat } from "@/lib/coinSettings";
import { bad, hasKey, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";

/** Admin: save which Telegram channel cards are posted to. Body: { chat } ("@name", "t.me/name" or a numeric id; empty clears it). */
export async function PUT(req) {
  const { user, error } = await requireApiPerm("coin");
  if (error) return error;
  const body = await readJson(req);
  if (!hasKey(body, "chat")) return bad("Nothing to change");
  const raw = typeof body.chat === "string" ? body.chat.trim() : "";
  const chat = raw ? cleanChatTarget(raw) : "";
  if (raw && !chat) return bad("Use the channel’s public name, like @ReviewBoosterRBT (or t.me/ReviewBoosterRBT)");
  await saveTgChat(chat, user.email);
  return Response.json({ ok: true, chat: (await readCoinSettings()).tgChat });
}
