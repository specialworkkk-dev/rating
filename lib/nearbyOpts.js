// The optional new parts of the lari wala screen and the customer app, database side. All OFF until the admin turns them on.
// Stored in AppSetting _id "nearbyopts". See lib/nearbyOptsCore.js for what each switch does.
import { cache } from "react";
import { connectDB } from "@/lib/db";
import { NO_OPTS, OPT_KEYS, readOpts } from "@/lib/nearbyOptsCore";
import AppSetting from "@/models/AppSetting";

const DOWN_MS = 5_000; // the database did not answer: for this long nobody else waits for it to find that out (each wait is 8 seconds)
const TTL = 15_000; // this server re-reads the switches at most every 15 seconds
let memo = null;

/**
 * Every switch of lib/nearbyOptsCore.js (false unless the admin switched it on), and with them:
 *  walk: the walk preview before Google Maps opens (stored apart, in "nearbyguide", and read together with the rest);
 *  at: when any of them was last changed. It goes into the address of what phones ask for (optsParam), so an answer kept from before a change is never used after it;
 *  lookAt: when the customer app's look was last changed;
 *  unsure: the database did not answer, so nothing made with this may be kept for long; blind: and no earlier answer is known either (at and lookAt are -1).
 * Never throws. `fresh`: read now, never a copy up to 15 seconds old. `atLeast`: the asker already knows of a change made at that time.
 */
export async function getOpts({ fresh = false, atLeast = 0 } = {}) {
  const now = Date.now();
  // (An address with a made-up time can't make the database work: this server looks again at most once a second.)
  const behind = memo && atLeast > memo.opts.at && atLeast <= now + 60_000 && now - memo.read > 1000;
  if (!fresh && !behind && memo && memo.exp > now) return memo.opts;
  try {
    await connectDB();
    const docs = await AppSetting.find({ _id: { $in: ["nearbyopts", "nearbyguide"] } }).select(`${Object.values(OPT_KEYS).join(" ")} optNewLook optLookAt optChangedAt guideWalkOn guideChangedAt`).lean();
    const d = docs.find((x) => x._id === "nearbyopts");
    const g = docs.find((x) => x._id === "nearbyguide");
    const opts = { ...readOpts(d), walk: Boolean(g?.guideWalkOn), at: Math.max(ms(d?.optChangedAt), ms(g?.guideChangedAt)), lookAt: ms(d?.optLookAt) };
    memo = { opts, read: Date.now(), exp: Date.now() + TTL };
    return opts;
  } catch {
    const opts = { ...(memo?.opts || { ...NO_OPTS, walk: false, at: -1, lookAt: -1, blind: true }), unsure: true }; // a hiccup: keep the last answer, else everything off
    memo = { opts, read: Date.now(), exp: Date.now() + DOWN_MS };
    return opts;
  }
}
const ms = (v) => (v ? new Date(v).getTime() : 0);

/** The switches read for this very page (once per page): which look a page is drawn in must never be 15 seconds behind the page before it. */
export const getLook = cache(() => getOpts({ fresh: true }));

export async function setOpt(key, on, by) {
  const field = OPT_KEYS[key];
  if (!field) throw new Error("Unknown switch");
  await connectDB();
  await AppSetting.updateOne({ _id: "nearbyopts" }, { $set: { [field]: Boolean(on), optChangedAt: new Date(), optChangedBy: by, ...(key === "lookCustomer" ? { optLookAt: new Date() } : {}) } }, { upsert: true });
  memo = null;
}

/** The walk preview's switch (Admin → Deals). */
export async function setWalkOn(on, by) {
  await connectDB();
  await AppSetting.updateOne({ _id: "nearbyguide" }, { $set: { guideWalkOn: Boolean(on), guideChangedAt: new Date(), guideChangedBy: by } }, { upsert: true });
  memo = null;
}
