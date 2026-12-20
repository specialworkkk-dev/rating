// Settings of the public RBT coin page (Admin → Coin), kept in AppSetting
// (_id "coin"). Everything is OFF until the admin turns it on.
import { revalidateTag, unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { CELEBRATION_IDS } from "@/lib/coinCelebrations";
import { cleanChatTarget } from "@/lib/coinCards";
import { addHttpsIfMissing, withHttps } from "@/lib/urlInput";
import AppSetting from "@/models/AppSetting";

export const COIN_SETTINGS_TAG = "coin-settings";

/** https://t.me/… or https://telegram.me/… only. Returns the cleaned URL or null. */
export function cleanTelegramUrl(v) {
  if (typeof v !== "string") return null;
  const s = withHttps(v);
  if (!s || s.length > 200) return null;
  let u;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || !["t.me", "telegram.me"].includes(u.hostname) || u.username || u.password || u.port) return null;
  if (u.pathname.length < 2) return null; // a link to the bare domain is no community
  return u.href;
}

/** A site origin such as https://rbt.example.com (no path). Returns it or null. localhost is allowed over http for testing. */
export function cleanOrigin(v) {
  if (typeof v !== "string") return null;
  const s = addHttpsIfMissing(v).replace(/\/+$/, "");
  if (!s || s.length > 200) return null;
  let u;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  const local = ["localhost", "127.0.0.1"].includes(u.hostname);
  if (u.protocol !== "https:" && !(local && u.protocol === "http:")) return null;
  if (u.username || u.password || u.pathname !== "/" || u.search || u.hash) return null;
  return u.origin;
}

/** Straight from the database (the admin page uses this, so it always shows the truth). */
export async function readCoinSettings() {
  await connectDB();
  const d = (await AppSetting.findById("coin").lean()) || {};
  return {
    enabled: Boolean(d.enabled),
    telegramUrl: cleanTelegramUrl(d.telegramUrl) || "",
    origin: cleanOrigin(d.origin) || "",
    changedAt: d.coinChangedAt ? new Date(d.coinChangedAt).toISOString() : null,
    changedBy: d.coinChangedBy || null,
    tgChat: cleanChatTarget(d.tgChat) || "",
    milestonesOn: Boolean(d.milestonesOn),
    milestonesAutoPublish: Boolean(d.milestonesAutoPublish),
    milestones: (d.milestones || []).map((m) => ({
      _id: String(m._id),
      scans: m.scans,
      title: m.title || "",
      message: m.message || "",
      kind: m.kind,
      bonusRbt: m.bonusRbt || 0,
      txUrl: m.txUrl || "",
      reachedAt: m.reachedAt ? new Date(m.reachedAt).toISOString() : null,
      reachedScans: m.reachedScans ?? null,
      pendingAt: m.pendingAt ? new Date(m.pendingAt).toISOString() : null,
      pendingScans: m.pendingScans ?? null,
    })),
    celebration:
      d.celebration?.seq > 0 && CELEBRATION_IDS.includes(d.celebration.kind)
        ? {
            seq: d.celebration.seq,
            kind: d.celebration.kind,
            title: d.celebration.title || "",
            message: d.celebration.message || "",
            at: d.celebration.at ? new Date(d.celebration.at).toISOString() : null,
          }
        : null,
  };
}

/** The same, cached (refreshed the moment the admin saves) for the public API. */
export const getCoinSettings = unstable_cache(readCoinSettings, ["coin-settings-v4"], { tags: [COIN_SETTINGS_TAG], revalidate: 300 });

export async function saveCoinSettings({ enabled, telegramUrl, origin }, by) {
  await connectDB();
  await AppSetting.updateOne(
    { _id: "coin" },
    { $set: { enabled: Boolean(enabled), telegramUrl, origin, coinChangedAt: new Date(), coinChangedBy: by } },
    { upsert: true }
  );
  revalidateTag(COIN_SETTINGS_TAG, { expire: 0 });
}

/** Play a celebration: the number goes up by one, so every open coin page sees it once. */
export async function saveCelebration({ kind, title, message }) {
  await connectDB();
  await AppSetting.updateOne(
    { _id: "coin" },
    {
      $inc: { "celebration.seq": 1 },
      $set: { "celebration.kind": kind, "celebration.title": title, "celebration.message": message, "celebration.at": new Date() },
    },
    { upsert: true }
  );
  revalidateTag(COIN_SETTINGS_TAG, { expire: 0 });
}

/** Save the milestone list and its on/off switch (the milestones' own "reached" marks come from cleanMilestones). */
export async function saveMilestones({ on, milestones }, by) {
  await connectDB();
  await AppSetting.updateOne({ _id: "coin" }, { $set: { milestonesOn: Boolean(on), milestones, coinChangedAt: new Date(), coinChangedBy: by } }, { upsert: true });
  revalidateTag(COIN_SETTINGS_TAG, { expire: 0 });
}

/** Where cards are posted ("@channel" or a numeric id). Public information, so it lives in the database. */
export async function saveTgChat(chat, by) {
  await connectDB();
  await AppSetting.updateOne({ _id: "coin" }, { $set: { tgChat: chat, coinChangedAt: new Date(), coinChangedBy: by } }, { upsert: true });
  revalidateTag(COIN_SETTINGS_TAG, { expire: 0 });
}

/** The last cards posted to Telegram (newest first), straight from the database. */
export async function readCardLog() {
  await connectDB();
  const d = await AppSetting.findById("coin").select("cardLog").lean();
  return (d?.cardLog || [])
    .slice(-10)
    .reverse()
    .map((c) => ({ at: c.at ? new Date(c.at).toISOString() : null, by: c.by || "", chat: c.chat || "", messageId: c.messageId ?? null, kind: c.kind || "", title: c.title || "" }));
}
