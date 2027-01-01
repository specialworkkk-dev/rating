// The optional new parts of the lari wala screen and the customer app, database side. All OFF until the admin turns them on.
// Stored in AppSetting _id "nearbyopts". See lib/nearbyOptsCore.js for what each switch does.
import { cache } from "react";
import { connectDB } from "@/lib/db";
import { NO_OPTS, OPT_KEYS, readOpts } from "@/lib/nearbyOptsCore";
import AppSetting from "@/models/AppSetting";

const DOWN_MS = 5_000; // the database did not answer: for this long nobody else waits for it to find that out (each wait is 8 seconds)
const TTL = 15_000; // this server re-reads the switches at most every 15 seconds
let memo = null;

/** { lariFirst, lariKeepAll, lariCat, lariLoc, newChips, lightPage }: all false unless the admin switched them on. Never throws; `unsure`: the database did not answer, so nothing made with this may be kept for long; `blind`: and no earlier answer is known either (`lookAt` -1: an open app then asks by itself, components/look/LkMark.jsx). */
export async function getOpts({ fresh = false } = {}) { // fresh: the admin screens always read the switches themselves, never a copy up to 15 seconds old
  if (!fresh && memo && memo.exp > Date.now()) return memo.opts;
  try {
    await connectDB();
    const d = await AppSetting.findById("nearbyopts").select(`${Object.values(OPT_KEYS).join(" ")} optNewLook optLookAt`).lean();
    const opts = { ...readOpts(d), lookAt: d?.optLookAt ? new Date(d.optLookAt).getTime() : 0 };
    memo = { opts, exp: Date.now() + TTL };
    return opts;
  } catch {
    const opts = { ...(memo?.opts || { ...NO_OPTS, lookAt: -1, blind: true }), unsure: true }; // a hiccup: keep the last answer, else everything off
    memo = { opts, exp: Date.now() + DOWN_MS };
    return opts;
  }
}

/** The switches read for this very page (once per page): which look a page is drawn in must never be 15 seconds behind the page before it. */
export const getLook = cache(() => getOpts({ fresh: true }));

export async function setOpt(key, on, by) {
  const field = OPT_KEYS[key];
  if (!field) throw new Error("Unknown switch");
  await connectDB();
  await AppSetting.updateOne({ _id: "nearbyopts" }, { $set: { [field]: Boolean(on), optChangedAt: new Date(), optChangedBy: by, ...(key === "lookCustomer" ? { optLookAt: new Date() } : {}) } }, { upsert: true });
  memo = null;
}
