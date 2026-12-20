import { cardTexts, cleanCaption, cleanCardFields, findHypeWords, isCardSize, pngSize, postUrl } from "@/lib/coinCards";
import { readCoinSettings } from "@/lib/coinSettings";
import { bad } from "@/lib/http";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireApiRole } from "@/lib/session";
import { logCardPost, sendCardToChannel } from "@/lib/telegramSend";

export const maxDuration = 30;
const MAX_BYTES = 8 * 1024 * 1024; // Telegram accepts up to 10 MB

/**
 * Admin: post a card to the Telegram channel. multipart/form-data:
 *   image   the PNG the screen drew (must be exactly one of the card sizes)
 *   fields  JSON of the card's text (checked for price / profit promises)
 *   caption text posted with the card (optional)
 *   silent  "1" to post without a notification sound
 */
export async function POST(req) {
  const { user, error } = await requireApiRole("admin");
  if (error) return error;
  const limit = await rateLimit(`card-send:${user.email}`, { limit: 20, windowMs: HOUR });
  if (!limit.ok) return tooMany(limit.retryAfter);

  const ct = req.headers.get("content-type") || "";
  if (!ct.toLowerCase().startsWith("multipart/form-data")) return bad("Send the card as a form upload", 415);
  let form;
  try {
    form = await req.formData();
  } catch {
    return bad("Couldn’t read the upload");
  }
  const image = form.get("image");
  if (!image || typeof image === "string" || typeof image.arrayBuffer !== "function") return bad("The card picture is missing");
  if (image.size > MAX_BYTES) return bad("The picture is too big");
  const png = new Uint8Array(await image.arrayBuffer());
  if (!isCardSize(pngSize(png))) return bad("That isn’t a card picture made by the card maker");

  let fields;
  try {
    fields = cleanCardFields(JSON.parse(String(form.get("fields") || "{}")));
  } catch {
    return bad("Bad card details");
  }
  if (!fields.title && !fields.message) return bad("Write a title or a message first");
  const caption = cleanCaption(String(form.get("caption") || ""));
  const hype = findHypeWords(`${cardTexts(fields)}\n${caption}`);
  if (hype.length) return bad(`Please remove words that promise a price or profit: ${hype.map((w) => `“${w}”`).join(", ")}`);

  const settings = await readCoinSettings();
  if (!settings.tgChat) return bad("Choose the Telegram channel first (“Channel to post to”)");

  const r = await sendCardToChannel({ chat: settings.tgChat, png, caption, silent: form.get("silent") === "1" });
  if (!r.ok) return bad(r.error, 502);
  await logCardPost({ by: user.email, chat: settings.tgChat, messageId: r.messageId, kind: fields.type, title: (fields.title || fields.message).slice(0, 80) });
  return Response.json({ ok: true, messageId: r.messageId, url: postUrl(settings.tgChat, r.messageId) });
}
