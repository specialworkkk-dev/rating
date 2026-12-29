// Admin switch for the walking help in the Nearby Deals app. OFF until the admin turns it on (Admin → Deals).
//  walk: the walk preview before Google Maps opens (animated path, walking time, landmark line, entrance photo)
import { connectDB } from "@/lib/db";
import AppSetting from "@/models/AppSetting";

const TTL = 15_000; // this server re-reads the switches at most every 15 seconds
let memo = null;

/** { walk } (false unless the admin switched it on). */
export async function getGuideFlags() {
  if (memo && memo.exp > Date.now()) return memo.flags;
  try {
    await connectDB();
    const d = await AppSetting.findById("nearbyguide").select("guideWalkOn").lean();
    const flags = { walk: Boolean(d?.guideWalkOn) };
    memo = { flags, exp: Date.now() + TTL };
    return flags;
  } catch {
    return memo?.flags || { walk: false }; // a hiccup: keep the last answer, else off
  }
}

export async function setWalkOn(on, by) {
  await connectDB();
  await AppSetting.updateOne({ _id: "nearbyguide" }, { $set: { guideWalkOn: Boolean(on), guideChangedAt: new Date(), guideChangedBy: by } }, { upsert: true });
  memo = null;
}
