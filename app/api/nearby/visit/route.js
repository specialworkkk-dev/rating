import { createHmac } from "node:crypto";
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { bad, readJson } from "@/lib/http";
import { memLimit } from "@/lib/memLimit";
import { getClientIp, hashIp, HOUR, ipGroup, tooMany } from "@/lib/rateLimit";
import DealVisit from "@/models/DealVisit";

const idHash = (v) => createHmac("sha256", process.env.IP_HASH_SECRET || process.env.AUTH_SECRET || "dev-secret").update(`visit:${v}`).digest("base64url").slice(0, 22);

/** A phone opened the Nearby Deals app today. Body: { d } (the app's random id). Counted once per phone per day; nothing else is kept. */
export async function POST(req) {
  const ip = hashIp(ipGroup(getClientIp(req)));
  const rl = memLimit(`nearbyvisit:${ip}`, { limit: 30, windowMs: HOUR }); // quick guard, no database write
  if (!rl.ok) return tooMany(rl.retryAfter);
  const { d } = await readJson(req);
  if (typeof d !== "string" || !/^[A-Za-z0-9_-]{16,40}$/.test(d)) return bad("Invalid visit");
  await connectDB();
  const day = istToday();
  await DealVisit.updateOne({ _id: `${day}:${idHash(d)}` }, { $setOnInsert: { day, createdAt: new Date(), purgeAt: new Date(Date.now() + 120 * 86400e3) } }, { upsert: true }).catch((e) => {
    if (e?.code !== 11000) throw e;
  });
  return Response.json({ ok: true });
}
