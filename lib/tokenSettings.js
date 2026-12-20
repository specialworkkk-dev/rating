// The admin's token switches (Admin → Token). Read often, changed rarely, so
// they are cached and refreshed the moment a switch is flipped.
import { revalidateTag, unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { termsVersionFor } from "@/lib/legal";
import { CFG_FIELDS, describeChanges } from "@/lib/tokenCfgCore";
import AppSetting from "@/models/AppSetting";

export const TOKEN_SETTINGS_TAG = "token-settings";
export const SWITCH_KEYS = ["ownersTold", "legalOk", "burnsPaused", "holdDiscount", "ticketsRequired"];

/** The admin-typed settings as plain values; anything not set is null. */
function plainCfg(c) {
  const out = {};
  for (const k of CFG_FIELDS) out[k] = c?.[k] ?? null;
  out.tiers = Array.isArray(c?.tiers) && c.tiers.length ? c.tiers.map((t) => ({ min: t.min, pct: t.pct })) : null;
  return out;
}

const plain = (s) => ({ on: Boolean(s?.on), at: s?.at ? new Date(s.at).toISOString() : null, by: s?.by || null });

export const getTokenSettings = unstable_cache(
  async () => {
    await connectDB();
    const doc = (await AppSetting.findById("token").lean()) || {};
    return {
      ownersTold: plain(doc.ownersTold),
      legalOk: plain(doc.legalOk),
      burnsPaused: plain(doc.burnsPaused),
      holdDiscount: plain(doc.holdDiscount),
      ticketsRequired: plain(doc.ticketsRequired),
      cfg: plainCfg(doc.cfg),
      cfgAt: doc.cfg?.at ? new Date(doc.cfg.at).toISOString() : null,
      cfgBy: doc.cfg?.by || null,
      cfgHistory: (doc.cfgHistory || []).slice(-8).reverse().map((h) => ({ at: h.at ? new Date(h.at).toISOString() : null, by: h.by || null, changes: h.changes || [] })),
      history: (doc.history || []).slice(-20).reverse().map((h) => ({ ...h, at: h.at ? new Date(h.at).toISOString() : null })),
    };
  },
  ["token-settings-v4"],
  { tags: [TOKEN_SETTINGS_TAG], revalidate: 300 }
);

/** The Terms version owners must have agreed to right now. */
export async function getTermsVersion() {
  const s = await getTokenSettings();
  return termsVersionFor(s.ownersTold.on, s.holdDiscount.on);
}

export async function setTokenSwitch(key, on, by) {
  if (!SWITCH_KEYS.includes(key)) throw new Error("Unknown switch");
  await connectDB();
  // Re-sending the state it already has (double click, stale tab) must not move the "since" time.
  const cur = await AppSetting.findById("token").select(key).lean();
  if (cur?.[key] && Boolean(cur[key].on) === Boolean(on)) return;
  const at = new Date();
  await AppSetting.updateOne(
    { _id: "token" },
    { $set: { [key]: { on: Boolean(on), at, by } }, $push: { history: { $each: [{ key, on: Boolean(on), at, by }], $slice: -200 } } },
    { upsert: true }
  );
  revalidateTag(TOKEN_SETTINGS_TAG, { expire: 0 });
}

/** Save the admin-typed token settings (already checked by cleanTokenCfg) and log what changed. */
export async function saveTokenCfg(value, by) {
  await connectDB();
  const before = plainCfg((await AppSetting.findById("token").select("cfg").lean())?.cfg);
  const changes = describeChanges(before, value);
  const at = new Date();
  const update = { $set: { cfg: { ...value, tiers: value.tiers || [], at, by } } };
  if (changes.length) update.$push = { cfgHistory: { $each: [{ at, by, changes }], $slice: -50 } };
  await AppSetting.updateOne({ _id: "token" }, update, { upsert: true });
  revalidateTag(TOKEN_SETTINGS_TAG, { expire: 0 });
  return changes;
}
