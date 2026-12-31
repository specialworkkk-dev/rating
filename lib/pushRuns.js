// The notification jobs' own notebook (AppSetting "nearbypush"): when each last ran and what it did, for the admin; and, for a job with very
// many phones, how far it got, so the next call goes on from there. Also the lock that keeps two calls at the same moment from both sending.
import { randomUUID } from "node:crypto";
import { connectDB } from "@/lib/db";
import AppSetting from "@/models/AppSetting";

const ID = "nearbypush";
const LOCK_MS = 330_000; // longer than one call can last (maxDuration of the two routes), so a job that was cut off frees itself

/** Only one call at a time does this job. Returns { id, work: what was written down about it so far }, or null when another call is at it. */
export async function takeJob(name) {
  await connectDB();
  const id = randomUUID();
  const now = new Date();
  const until = `pushWork.${name}.until`;
  for (let again = false; ; again = true) {
    try {
      const doc = await AppSetting.findOneAndUpdate(
        { _id: ID, $or: [{ [until]: null }, { [until]: { $lt: now } }] },
        { $set: { [until]: new Date(now.getTime() + LOCK_MS), [`pushWork.${name}.lock`]: id } },
        { upsert: true, returnDocument: "after", lean: true }
      );
      const work = doc?.pushWork?.[name];
      return work?.lock === id ? { id, work } : null;
    } catch (err) {
      if (err?.code !== 11000) throw err;
      // The notebook is there but didn't match: this job is locked. (Asked once more: another job may have made the notebook at this very moment.)
      if (again) return null;
    }
  }
}

/** Write down how far the job is (only while the lock is still ours). */
export const saveWork = (name, id, fields) =>
  AppSetting.updateOne({ _id: ID, [`pushWork.${name}.lock`]: id }, { $set: Object.fromEntries(Object.entries(fields).map(([k, v]) => [`pushWork.${name}.${k}`, v])) });

export const endJob = (name, id) => AppSetting.updateOne({ _id: ID, [`pushWork.${name}.lock`]: id }, { $set: { [`pushWork.${name}.until`]: null } });

/** Give what is left of a time of day to the job that sends one call after another (the queue was switched off halfway). */
export const handOver = (name, fields) => AppSetting.updateOne({ _id: ID }, { $set: Object.fromEntries(Object.entries(fields).map(([k, v]) => [`pushWork.${name}.${k}`, v])) }, { upsert: true });

/** What is written down about every job now: { morning: { day, startedAt, state, until ... }, ... } */
export async function jobsWork() {
  await connectDB();
  return (await AppSetting.findById(ID).select("pushWork").lean())?.pushWork || {};
}

const KEPT = ["reason", "capped", "failed", "removed", "skipped", "why", "remaining", "startedAt"];

/** Remember when a job last ran (and what it did), so the admin can see the outside scheduler really calls it. Never fails the job. */
export async function noteRun(name, out) {
  const run = { at: new Date(), sent: out.sent || 0, candidates: out.candidates ?? out.due ?? 0, status: out.status || "ok" };
  for (const k of KEPT) if (out[k] != null) run[k] = out[k];
  await AppSetting.updateOne({ _id: ID }, { $set: { [`pushRuns.${name}`]: run } }, { upsert: true }).catch(() => {});
}

/** A run that could not start (the notification keys are missing): still written down, so the admin sees it instead of "never run". */
export async function noteOff(name, out, dry) {
  if (!dry) {
    await connectDB().catch(() => {});
    await noteRun(name, out);
  }
  return out;
}
