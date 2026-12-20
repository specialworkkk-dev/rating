// Whole-app milestones: the scan total, and announcing a milestone once when the total passes it.
// The total only decides WHEN to celebrate. Nothing here sends or burns tokens: the bonus amount
// is a fixed number the admin typed, announced on the coin page; the team burns it by hand.
import { revalidateTag, unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { refreshPosts } from "@/lib/coinPosts";
import { COIN_SETTINGS_TAG, readCoinSettings, saveCelebration } from "@/lib/coinSettings";
import { crossedMilestones, publicMilestones } from "@/lib/coinMilestonesCore";
import { ensureAllDailyCounts } from "@/lib/totals";
import AppSetting from "@/models/AppSetting";
import CoinPost from "@/models/CoinPost";
import ShopDay from "@/models/ShopDay";

/** Customer scans of every shop together, all time (owners' own visits are never counted). Cached for 60 s. */
export const appScanTotal = unstable_cache(
  async () => {
    await connectDB();
    await ensureAllDailyCounts();
    const [row] = await ShopDay.aggregate([{ $group: { _id: null, n: { $sum: "$scans" } } }]);
    return row?.n || 0;
  },
  ["app-scan-total-v1"],
  { revalidate: 60 }
);

const fmtIn = (n) => Number(n).toLocaleString("en-IN");

/**
 * Announce milestones the total has passed, each exactly once: the "reached" mark is set with one atomic
 * update, so two callers at the same moment can't announce it twice. Only the highest one plays a
 * celebration (the page plays the latest), but each gets a news post.
 */
async function publishMilestones(due, total) {
  const now = new Date();
  const claimed = [];
  for (const m of due) {
    const r = await AppSetting.updateOne(
      { _id: "coin", milestones: { $elemMatch: { _id: m._id, reachedAt: null } } },
      { $set: { "milestones.$.reachedAt": now, "milestones.$.reachedScans": Math.round(total) }, $unset: { "milestones.$.pendingAt": "", "milestones.$.pendingScans": "" } }
    );
    if (r.modifiedCount === 1) claimed.push(m);
  }
  if (claimed.length === 0) return false; // someone else announced it a moment ago

  for (const m of claimed) {
    const bonus = m.bonusRbt > 0 ? ` A bonus burn of ${fmtIn(m.bonusRbt)} RBT is announced.` : "";
    await CoinPost.create({
      kind: "news",
      title: `${fmtIn(m.scans)} scans reached!`.slice(0, 80),
      text: `${m.title}.${bonus}`.slice(0, 300),
      by: "milestone",
    }).catch((err) => console.error("[milestone] post failed:", String(err?.message || err).slice(0, 120)));
  }
  refreshPosts();

  const top = claimed[claimed.length - 1];
  try {
    await saveCelebration({ kind: top.kind, title: top.title, message: top.message || (top.bonusRbt > 0 ? `Bonus burn: ${fmtIn(top.bonusRbt)} RBT` : "") }); // also clears the settings cache
  } catch (err) {
    console.error("[milestone] celebration failed:", String(err?.message || err).slice(0, 120)); // the goal still counts as reached
  }
  revalidateTag(COIN_SETTINGS_TAG, { expire: 0 });
  return true;
}

/**
 * Called when the page is read. A goal the total has passed is either announced at once (the admin chose
 * "publish automatically") or, by default, marked "waiting for approval": nothing public happens until the
 * admin approves it, so a burst of fake scans can never create a public announcement by itself.
 * Returns the milestone list as it is now.
 */
export async function announceReached(settings, total) {
  if (!settings.milestonesOn) return settings.milestones;
  const due = crossedMilestones(settings.milestones, total);
  if (due.length === 0) return settings.milestones;
  await connectDB();
  if (settings.milestonesAutoPublish) {
    if (!(await publishMilestones(due, total))) return (await readCoinSettings()).milestones;
    return (await readCoinSettings()).milestones;
  }
  let marked = false;
  const now = new Date();
  for (const m of due) {
    if (m.pendingAt) continue;
    const r = await AppSetting.updateOne(
      { _id: "coin", milestones: { $elemMatch: { _id: m._id, reachedAt: null, pendingAt: null } } },
      { $set: { "milestones.$.pendingAt": now, "milestones.$.pendingScans": Math.round(total) } }
    );
    if (r.modifiedCount === 1) marked = true;
  }
  if (!marked) return settings.milestones;
  revalidateTag(COIN_SETTINGS_TAG, { expire: 0 });
  return (await readCoinSettings()).milestones;
}

/** Admin: approve a waiting milestone, announcing it now (exactly once). */
export async function approveMilestone(id) {
  const settings = await readCoinSettings();
  const m = settings.milestones.find((x) => x._id === id);
  if (!m) return { ok: false, error: "That milestone no longer exists." };
  if (m.reachedAt) return { ok: false, error: "That milestone was already announced." };
  const total = await appScanTotal();
  if (total < m.scans) return { ok: false, error: "The scan total is below this goal now, so it can't be announced." };
  const done = await publishMilestones([m], total);
  return done ? { ok: true } : { ok: false, error: "That milestone was already announced." };
}

/** Admin: remove a milestone that has not been announced (for example one a burst of fake scans passed). */
export async function dismissMilestone(id) {
  await connectDB();
  const r = await AppSetting.updateOne({ _id: "coin" }, { $pull: { milestones: { _id: id, reachedAt: null } } });
  revalidateTag(COIN_SETTINGS_TAG, { expire: 0 });
  return r.modifiedCount === 1 ? { ok: true } : { ok: false, error: "That milestone was already announced or removed." };
}

/** Admin: switch between "ask me first" (default) and "announce automatically". */
export async function setMilestoneAutoPublish(on, by) {
  await connectDB();
  await AppSetting.updateOne({ _id: "coin" }, { $set: { milestonesAutoPublish: Boolean(on), coinChangedAt: new Date(), coinChangedBy: by } }, { upsert: true });
  revalidateTag(COIN_SETTINGS_TAG, { expire: 0 });
}

/** The "milestones" part of the public coin API (null when off or empty). Never throws. */
export async function milestonesForPublic(settings) {
  if (!settings.milestonesOn || !settings.milestones?.length) return null;
  try {
    const total = await appScanTotal();
    const list = await announceReached(settings, total);
    return publicMilestones(true, list, total);
  } catch (err) {
    console.error("[coin] milestones failed:", String(err?.message || err).slice(0, 120));
    return null;
  }
}
