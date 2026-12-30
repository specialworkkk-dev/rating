import { adminAds, isAdImage } from "@/lib/ads";
import { cleanAd } from "@/lib/adsCore";
import { connectDB } from "@/lib/db";
import { clearNearbyCache } from "@/lib/deals";
import { bad, readJson } from "@/lib/http";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireApiPerm } from "@/lib/session";
import AdCampaign from "@/models/AdCampaign";
import Shop from "@/models/Shop";

export const dynamic = "force-dynamic";

const MAX_CAMPAIGNS = 300;

/** Every campaign with its figures. */
export async function GET() {
  const { error } = await requireApiPerm("deals");
  if (error) return error;
  return Response.json({ ads: await adminAds() }, { headers: { "cache-control": "no-store" } });
}

/** Create a campaign. Body: see cleanAd. */
export async function POST(req) {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  const rl = await rateLimit(`adsedit:${user.email}`, { limit: 120, windowMs: HOUR, failClosed: true });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const r = cleanAd(await readJson(req), { isImage: isAdImage });
  if (r.error) return bad(r.error);
  await connectDB();
  if (r.data.target.kind === "shop" && !(await Shop.exists({ slug: r.data.target.value }))) return bad("No shop has that address name. Copy the last part of the shop’s link.");
  if ((await AdCampaign.estimatedDocumentCount()) >= MAX_CAMPAIGNS) return bad(`There are already ${MAX_CAMPAIGNS} campaigns. Delete old ones first.`);
  const last = await AdCampaign.findOne({}).sort({ order: -1 }).select("order").lean();
  const doc = await AdCampaign.create({ ...r.data, order: (last?.order || 0) + 1, createdBy: user.email });
  clearNearbyCache();
  return Response.json({ ok: true, id: String(doc._id) });
}
