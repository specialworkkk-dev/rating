// Settings of the public RBT coin page (Admin → Coin), kept in AppSetting
// (_id "coin"). Everything is OFF until the admin turns it on.
import { revalidateTag, unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import AppSetting from "@/models/AppSetting";

export const COIN_SETTINGS_TAG = "coin-settings";

/** https://t.me/… or https://telegram.me/… only. Returns the cleaned URL or null. */
export function cleanTelegramUrl(v) {
  if (typeof v !== "string") return null;
  const s = v.trim();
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
  const s = v.trim().replace(/\/+$/, "");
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
  };
}

/** The same, cached (refreshed the moment the admin saves) for the public API. */
export const getCoinSettings = unstable_cache(readCoinSettings, ["coin-settings-v1"], { tags: [COIN_SETTINGS_TAG], revalidate: 300 });

export async function saveCoinSettings({ enabled, telegramUrl, origin }, by) {
  await connectDB();
  await AppSetting.updateOne(
    { _id: "coin" },
    { $set: { enabled: Boolean(enabled), telegramUrl, origin, coinChangedAt: new Date(), coinChangedBy: by } },
    { upsert: true }
  );
  revalidateTag(COIN_SETTINGS_TAG, { expire: 0 });
}
