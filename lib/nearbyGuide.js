// Admin switches for the walking help in the Nearby Deals app. Both are OFF until the admin turns them on (Admin → Deals).
//  walk:    the walk preview before Google Maps opens (animated path, walking time, landmark line, entrance photo)
//  compass: "Guide me" (a live arrow to the shop) and the anonymous "arrived" count
import { connectDB } from "@/lib/db";
import AppSetting from "@/models/AppSetting";

const KEYS = { walk: "guideWalkOn", compass: "guideCompassOn" };
const TTL = 15_000; // this server re-reads the switches at most every 15 seconds
let memo = null;

/** { walk, compass } (both false unless the admin switched them on). */
export async function getGuideFlags() {
  if (memo && memo.exp > Date.now()) return memo.flags;
  try {
    await connectDB();
    const d = await AppSetting.findById("nearbyguide").select("guideWalkOn guideCompassOn").lean();
    const flags = { walk: Boolean(d?.guideWalkOn), compass: Boolean(d?.guideCompassOn) };
    memo = { flags, exp: Date.now() + TTL };
    return flags;
  } catch {
    return memo?.flags || { walk: false, compass: false }; // a hiccup: keep the last answer, else off
  }
}

export async function setGuideFlag(which, on, by) {
  const field = KEYS[which];
  if (!field) throw new Error("Unknown switch");
  await connectDB();
  await AppSetting.updateOne({ _id: "nearbyguide" }, { $set: { [field]: Boolean(on), guideChangedAt: new Date(), guideChangedBy: by } }, { upsert: true });
  memo = null;
}
