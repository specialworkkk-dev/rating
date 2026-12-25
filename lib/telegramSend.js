// Posting a card to the Telegram channel with the project's own bot (server only).
// The bot token is a SECRET: it is read from the TELEGRAM_BOT_TOKEN setting in Vercel, never stored
// in the database, never sent to the browser and never written to a log or an error message.
import { connectDB } from "@/lib/db";
import AppSetting from "@/models/AppSetting";

const TOKEN_RE = /^\d{6,12}:[A-Za-z0-9_-]{30,}$/;

/** Bot token from the environment, or null when it isn't set (or doesn't look like a token). */
function botToken() {
  const t = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  return TOKEN_RE.test(t) ? t : null;
}

/** https://api.telegram.org, or a local address for tests only. */
function apiBase() {
  const b = (process.env.TELEGRAM_API_BASE || "https://api.telegram.org").trim().replace(/\/+$/, "");
  try {
    const u = new URL(b);
    const local = ["localhost", "127.0.0.1"].includes(u.hostname);
    if (u.protocol === "https:" || (local && u.protocol === "http:")) return u.origin;
  } catch {}
  return "https://api.telegram.org";
}

/** What the admin screen needs to know (never the token itself). */
export function telegramStatus() {
  const raw = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  return { botReady: Boolean(botToken()), botSetButBad: Boolean(raw) && !botToken() };
}

const scrub = (s) => String(s || "").replace(/\d{6,12}:[A-Za-z0-9_-]{30,}/g, "[token]").slice(0, 200);

function friendly(status, description, retryAfter) {
  const d = String(description || "").toLowerCase();
  if (status === 401 || d.includes("unauthorized")) return "Telegram doesn’t accept the bot token. Check TELEGRAM_BOT_TOKEN in Vercel (it may have been revoked).";
  if (d.includes("chat not found")) return "Telegram can’t find that channel. Check the channel name, and that the bot was added to the channel as an admin.";
  if (d.includes("not enough rights") || d.includes("have no rights") || d.includes("need administrator")) return "The bot can’t post there. In the channel → Administrators, give the bot the “Post messages” right.";
  if (d.includes("bot was kicked") || d.includes("bot is not a member")) return "The bot is not in the channel. Add it as an administrator first.";
  if (status === 429) return `Telegram says too many posts. Try again in ${Number(retryAfter) || 30} seconds.`;
  return `Telegram refused it${description ? `: ${scrub(description)}` : ` (error ${status})`}`;
}

/**
 * Post a picture with a caption to the channel. `png` is a Buffer/Uint8Array. No formatting is applied
 * (plain text), so nothing typed in the caption can turn into a hidden link.
 * Returns { ok: true, messageId } or { ok: false, error }.
 */
export async function sendCardToChannel({ chat, png, caption, silent }) {
  const token = botToken();
  if (!token) return { ok: false, error: "The Telegram bot isn’t set up yet (TELEGRAM_BOT_TOKEN is missing in Vercel)." };
  const form = new FormData();
  form.set("chat_id", chat);
  form.set("photo", new Blob([png], { type: "image/png" }), "rbt-card.png");
  if (caption) form.set("caption", caption);
  if (silent) form.set("disable_notification", "true");
  let res;
  try {
    res = await fetch(`${apiBase()}/bot${token}/sendPhoto`, { method: "POST", body: form, signal: AbortSignal.timeout(20_000) });
  } catch {
    return { ok: false, error: "Telegram didn’t answer in time. The card may still have been posted: look in the channel before you try again." };
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.ok) return { ok: false, error: friendly(res.status, json?.description, json?.parameters?.retry_after) };
  return { ok: true, messageId: Number(json.result?.message_id) || null };
}

/** The admin's own private chat with the bot (a number, from ADMIN_ALERT_CHAT_ID in Vercel), or null. Never a public channel. */
export function adminAlertChat() {
  const v = (process.env.ADMIN_ALERT_CHAT_ID || "").trim();
  return /^-?\d{5,16}$/.test(v) ? v : null;
}

/** A plain-text message to one chat (no formatting, so nothing typed can turn into a link). Returns { ok: true } or { ok: false, error }. */
export async function sendTelegramText({ chat, text }) {
  const token = botToken();
  if (!token) return { ok: false, error: "The Telegram bot isn’t set up yet (TELEGRAM_BOT_TOKEN is missing in Vercel)." };
  let res;
  try {
    res = await fetch(`${apiBase()}/bot${token}/sendMessage`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chat, text: String(text).slice(0, 3500) }), signal: AbortSignal.timeout(15_000) });
  } catch {
    return { ok: false, error: "Telegram didn’t answer in time." };
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json?.ok) return { ok: false, error: friendly(res.status, json?.description, json?.parameters?.retry_after) };
  return { ok: true };
}

/** Remember who posted what (the last 20). A failure to write the note never undoes the post. */
export async function logCardPost(entry) {
  try {
    await connectDB();
    await AppSetting.updateOne({ _id: "coin" }, { $push: { cardLog: { $each: [{ ...entry, at: new Date() }], $slice: -20 } } }, { upsert: true });
  } catch (err) {
    console.error("[card] log failed:", String(err?.message || err).slice(0, 120));
  }
}
