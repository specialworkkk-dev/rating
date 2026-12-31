// The three queues of Admin → Services → Queues: which are switched on. All are off until the admin switches them on; off means everything is done at
// once, the way it always was. (The setting is AppSetting _id "queues".)
import { connectDB } from "@/lib/db";
import AppSetting from "@/models/AppSetting";

const TTL = 15_000; // this server re-reads the switches at most every 15 seconds
const ID = "queues";
export const QUEUES = ["push", "taps", "visits"];
const FIELD = { push: "qPush", taps: "qTaps", visits: "qVisits" };
const OFF = { push: false, taps: false, visits: false };
let memo = null;

/** { push, taps, visits }: true when switched on. Never throws: a hiccup keeps the last answer, else they are off. */
export async function getQueues({ fresh = false } = {}) {
  if (!fresh && memo && memo.exp > Date.now()) return memo.value;
  try {
    await connectDB();
    const d = await AppSetting.findById(ID).select(Object.values(FIELD).join(" ")).lean();
    const value = Object.fromEntries(QUEUES.map((q) => [q, Boolean(d?.[FIELD[q]])]));
    memo = { value, exp: Date.now() + TTL };
    return value;
  } catch {
    return memo?.value || OFF;
  }
}

export async function setQueue(name, on, by) {
  await connectDB();
  await AppSetting.updateOne({ _id: ID }, { $set: { [FIELD[name]]: on, qChangedAt: new Date(), qChangedBy: by } }, { upsert: true });
  memo = null;
}

/** What the jobs wrote down: { tick, save }. */
export async function queueNotes() {
  await connectDB();
  const d = await AppSetting.findById(ID).select("qTick qSave").lean();
  return { tick: d?.qTick || null, save: d?.qSave?.at ? d.qSave : null };
}
export const noteQueue = (fields) => AppSetting.updateOne({ _id: ID }, { $set: fields }, { upsert: true }).catch(() => {});
