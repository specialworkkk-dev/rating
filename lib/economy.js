// Economy mode, database side. The setting lives in AppSetting _id "economy": { auto, manual, autoOn, percent, at }.
// `auto` and `manual` are the admin's two switches (both off until the admin turns them on). `autoOn`/`percent` are written by the hourly usage check.
import { connectDB } from "@/lib/db";
import { economyState } from "@/lib/economyCore";
import AppSetting from "@/models/AppSetting";

const TTL = 15_000; // this server re-reads the setting at most every 15 seconds
let memo = null;

const ID = "economy";

/** { on, why, auto, manual, percent, at } as of now. Never throws: a hiccup keeps the last answer, else economy mode is off. */
export async function getEconomy({ fresh = false } = {}) { // fresh: the saved home page is kept for long, so it must not be built with a copy up to 15 seconds old
  if (!fresh && memo && memo.exp > Date.now()) return memo.value;
  try {
    await connectDB();
    const d = await AppSetting.findById(ID).select("ecoAuto ecoManual ecoPercent ecoAt").lean();
    const auto = Boolean(d?.ecoAuto);
    const manual = Boolean(d?.ecoManual);
    const percent = Number.isFinite(d?.ecoPercent) ? d.ecoPercent : 0;
    const value = { ...economyState({ auto, manual, percent }), auto, manual, percent, at: d?.ecoAt ? new Date(d.ecoAt).toISOString() : null };
    memo = { value, exp: Date.now() + TTL };
    return value;
  } catch {
    const value = memo?.value || { on: false, why: "", auto: false, manual: false, percent: 0, at: null };
    memo = { value, exp: Date.now() + 5_000 }; // the database did not answer: for 5 seconds nobody else waits 8 seconds to find that out
    return value;
  }
}

/** The admin's two switches. Only the fields given are changed. */
export async function setEconomy({ auto, manual }, by) {
  const set = { ecoChangedAt: new Date(), ecoChangedBy: by };
  if (typeof auto === "boolean") set.ecoAuto = auto;
  if (typeof manual === "boolean") set.ecoManual = manual;
  await connectDB();
  await AppSetting.updateOne({ _id: ID }, { $set: set }, { upsert: true });
  memo = null;
}

/** The hourly usage check reports how much of the month's allowance is used (the highest of requests and function calls). */
export async function noteUsagePercent(percent) {
  if (!Number.isFinite(percent)) return;
  await connectDB();
  await AppSetting.updateOne({ _id: ID }, { $set: { ecoPercent: Math.round(percent * 10) / 10, ecoAt: new Date() } }, { upsert: true });
  memo = null;
}
