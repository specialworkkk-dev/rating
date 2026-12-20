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
 * Announce every milestone the total has passed, each exactly once: the "reached" mark is set with
 * one atomic update, so two visitors at the same moment can't announce it twice. Only the highest
 * one plays a celebration (the page plays the latest), but each gets a news post.
 * Returns the milestone list as it is now.
 */
export async function announceReached(settings, total) {
  if (!settings.milestonesOn) return settings.milestones;
  const due = crossedMilestones(settings.milestones, total);
  if (due.length === 0) return settings.milestones;
  await connectDB();
  const now = new Date();
  const claimed = [];
  for (const m of due) {
    const r = await AppSetting.updateOne(
      { _id: "coin", milestones: { $elemMatch: { _id: m._id, reachedAt: null } } },
      { $set: { "milestones.$.reachedAt": now, "milestones.$.reachedScans": Math.round(total) } }
    );
    if (r.modifiedCount === 1) claimed.push(m);
  }
  if (claimed.length === 0) return (await readCoinSettings()).milestones; // another visitor announced it a moment ago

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
  return (await readCoinSettings()).milestones;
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
