// The optional new parts of the lari wala screen and the customer app, database side. All OFF until the admin turns them on.
// Stored in AppSetting _id "nearbyopts". See lib/nearbyOptsCore.js for what each switch does.
import { connectDB } from "@/lib/db";
import { NO_OPTS, OPT_KEYS } from "@/lib/nearbyOptsCore";
import AppSetting from "@/models/AppSetting";

const TTL = 15_000; // this server re-reads the switches at most every 15 seconds
let memo = null;

/** { lariFirst, lariKeepAll, lariCat, lariLoc, newChips, lightPage }: all false unless the admin switched them on. Never throws. */
export async function getOpts({ fresh = false } = {}) { // fresh: the admin screens always read the switches themselves, never a copy up to 15 seconds old
  if (!fresh && memo && memo.exp > Date.now()) return memo.opts;
  try {
    await connectDB();
    const d = await AppSetting.findById("nearbyopts").select(Object.values(OPT_KEYS).join(" ")).lean();
    const opts = Object.fromEntries(Object.entries(OPT_KEYS).map(([k, field]) => [k, Boolean(d?.[field])]));
    memo = { opts, exp: Date.now() + TTL };
    return opts;
  } catch {
    return memo?.opts || { ...NO_OPTS }; // a hiccup: keep the last answer, else everything off
  }
}

export async function setOpt(key, on, by) {
  const field = OPT_KEYS[key];
  if (!field) throw new Error("Unknown switch");
  await connectDB();
  await AppSetting.updateOne({ _id: "nearbyopts" }, { $set: { [field]: Boolean(on), optChangedAt: new Date(), optChangedBy: by } }, { upsert: true });
  memo = null;
}
