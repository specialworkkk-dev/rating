import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { bumpLink, cleanSource } from "@/lib/linkStats";
import { getClientIp, hashIp, ipGroup, MINUTE, rateLimit, tooMany } from "@/lib/rateLimit";
import Shop from "@/models/Shop";

/** Someone opened a shop's offers page from an Instagram / Facebook / WhatsApp link: count it (once per visit). */
export async function POST(req) {
  const rl = await rateLimit(`linkvisit:${hashIp(ipGroup(getClientIp(req)))}`, { limit: 60, windowMs: 10 * MINUTE });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const { slug, from } = await readJson(req);
  const source = cleanSource(from);
  if (!source) return bad("Unknown source");
  if (typeof slug !== "string" || !slug) return bad("Shop not found", 404);
  await connectDB();
  const shop = await Shop.findOne({ slug: slug.toLowerCase() }).select("_id").lean();
  if (!shop) return bad("Shop not found", 404);
  await bumpLink(shop._id, source, "visits");
  return Response.json({ ok: true });
}
