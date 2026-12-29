import { bad, readJson } from "@/lib/http";
import { connectDB } from "@/lib/db";
import { cleanPushInput } from "@/lib/nearbyPushCore";
import { KEEP_MS, pushId } from "@/lib/nearbyPush";
import { isPushServiceUrl } from "@/lib/pushHosts";
import { mayAsk, mayStore, networkOf } from "@/lib/crowdLimit";
import { tooMany } from "@/lib/rateLimit";
import NearbyPush from "@/models/NearbyPush";
import NearbyRemind from "@/models/NearbyRemind";

const okEndpoint = (e) => typeof e === "string" && e.length <= 600 && isPushServiceUrl(e);
const phoneOf = (e) => (okEndpoint(e) ? pushId(e) : null); // which phone it is, for the limits

/** A customer turns on notifications. Body: { subscription, topics, lat, lng, lang }. The position is rounded to about 100 m and may be left out (then only "Remind me" works). */
export async function POST(req) {
  const body = await readJson(req);
  const sub = body?.subscription;
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  const rl = await mayStore("pushOn", networkOf(req), phoneOf(sub?.endpoint));
  if (!rl.ok) return tooMany(rl.retryAfter);
  if (!okEndpoint(sub?.endpoint) || typeof p256dh !== "string" || typeof auth !== "string" || p256dh.length > 200 || auth.length > 100) return bad("That phone can’t get notifications");
  const c = cleanPushInput(body);
  await connectDB();
  const set = { endpoint: sub.endpoint, keys: { p256dh, auth }, topics: c.topics, lang: c.lang, purgeAt: new Date(Date.now() + KEEP_MS) };
  if (c.loc) Object.assign(set, { loc: c.loc, locAt: new Date() });
  await NearbyPush.updateOne({ _id: pushId(sub.endpoint) }, { $set: set, $setOnInsert: { createdAt: new Date() } }, { upsert: true });
  return Response.json({ ok: true, topics: c.topics });
}

/** The app was opened (new rough position), or the customer changed what they want. Body: { endpoint, lat?, lng?, topics?, lang? }. Does nothing for a phone we don't know. */
export async function PATCH(req) {
  const body = await readJson(req);
  const rl = mayAsk("pushPlace", networkOf(req), phoneOf(body?.endpoint)); // a quick guard with no database write (the app asks at most every few hours)
  if (!rl.ok) return tooMany(rl.retryAfter);
  if (!okEndpoint(body?.endpoint)) return bad("Invalid");
  const c = cleanPushInput(body);
  const set = { purgeAt: new Date(Date.now() + KEEP_MS) };
  if (Array.isArray(body.topics)) set.topics = c.topics;
  if (body.lang) set.lang = c.lang;
  if (c.loc) Object.assign(set, { loc: c.loc, locAt: new Date() });
  await connectDB();
  const r = await NearbyPush.updateOne({ _id: pushId(body.endpoint) }, { $set: set });
  return Response.json({ ok: true, known: r.matchedCount > 0 });
}

/** Turn notifications off: forget the phone and its reminders. Body: { endpoint }. */
export async function DELETE(req) {
  const body = await readJson(req);
  if (!okEndpoint(body?.endpoint)) return bad("Invalid");
  await connectDB();
  const id = pushId(body.endpoint);
  await Promise.all([NearbyPush.deleteOne({ _id: id }), NearbyRemind.deleteMany({ pushId: id })]);
  return Response.json({ ok: true });
}
