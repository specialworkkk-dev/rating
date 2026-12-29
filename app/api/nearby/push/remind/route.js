import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { pushId } from "@/lib/nearbyPush";
import { reminderTime } from "@/lib/nearbyPushCore";
import { isPushServiceUrl } from "@/lib/pushHosts";
import { mayStore, networkOf } from "@/lib/crowdLimit";
import { tooMany } from "@/lib/rateLimit";
import Deal from "@/models/Deal";
import NearbyPush from "@/models/NearbyPush";
import NearbyRemind from "@/models/NearbyRemind";

/** "Remind me" on one product. Body: { endpoint, dealId, on }. The phone must have turned notifications on. */
export async function POST(req) {
  const { endpoint, dealId, on } = await readJson(req);
  const phone = typeof endpoint === "string" && endpoint.length <= 600 && isPushServiceUrl(endpoint);
  const rl = await mayStore("remind", networkOf(req), phone ? pushId(endpoint) : null);
  if (!rl.ok) return tooMany(rl.retryAfter);
  if (!phone || !mongoose.isValidObjectId(dealId)) return bad("Invalid");
  await connectDB();
  const pid = pushId(endpoint);
  const _id = `${pid}:${dealId}`;
  if (on === false) {
    await NearbyRemind.deleteOne({ _id, sentAt: { $exists: false } });
    return Response.json({ ok: true, on: false });
  }
  if (!(await NearbyPush.exists({ _id: pid }))) return bad("Turn on notifications first", 409);
  const deal = await Deal.findById(dealId).select("endsAt hidden").lean();
  if (!deal || deal.hidden) return bad("That product is gone", 404);
  const at = reminderTime(deal.endsAt);
  if (!at) return bad("It ends too soon for a reminder", 409);
  if ((await NearbyRemind.countDocuments({ pushId: pid, sentAt: { $exists: false } })) >= 30) return bad("You already have 30 reminders", 409);
  await NearbyRemind.updateOne({ _id }, { $set: { pushId: pid, dealId: deal._id, notifyAt: at, purgeAt: new Date(deal.endsAt.getTime() + 3 * 86400e3) }, $unset: { sentAt: "" } }, { upsert: true });
  return Response.json({ ok: true, on: true, at: at.toISOString() });
}
