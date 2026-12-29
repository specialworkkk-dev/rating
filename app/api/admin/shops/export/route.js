import { connectDB } from "@/lib/db";
import { inPieces } from "@/lib/fileStream";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireApiPerm } from "@/lib/session";
import { isShopActive } from "@/lib/shop";
import { shopsWorkbook } from "@/lib/shopExport";
import { adminShop } from "@/lib/shopInput";
import { siteUrl } from "@/lib/site";
import { getActivityByShop } from "@/lib/stats";
import { getTermsVersion } from "@/lib/tokenSettings";
import Shop from "@/models/Shop";
import User from "@/models/User";

// The admin downloads every shop as an Excel file whenever needed (admin only).
export const maxDuration = 60;
export const dynamic = "force-dynamic";

// Long fields that are not in the file.
const NOT_IN_FILE = "-linkCard -walletChallenge -feedbackReminder -dealsLocation -dealsHours -dealsPhoto -dealsLandmark -dealsEntrance";

export async function GET() {
  const { user, error } = await requireApiPerm("exports");
  if (error) return error;
  const rl = await rateLimit(`shopexport:${user.email}`, { limit: 30, windowMs: HOUR, failClosed: true });
  if (!rl.ok) return tooMany(rl.retryAfter);
  await connectDB();
  const [docs, activity, termsVersion, site] = await Promise.all([Shop.find().select(NOT_IN_FILE).lean(), getActivityByShop(30), getTermsVersion(), siteUrl()]);
  docs.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0) || (String(a._id) < String(b._id) ? 1 : -1)); // newest first (sorted here: the database refuses to sort very many whole shops)
  const owners = await User.find({ _id: { $in: docs.map((s) => s.ownerId).filter(Boolean) } })
    .select("name email")
    .lean();
  const ownerById = Object.fromEntries(owners.map((o) => [String(o._id), o]));
  const shops = docs.map((s) => ({
    ...adminShop(s, ownerById[String(s.ownerId)], termsVersion),
    live: isShopActive(s),
    dealsLimit: s.dealsLimit || 0,
    activity: activity[String(s._id)] || { scans: 0, ratings: 0, googleClicks: 0, unread: 0 },
  }));
  const file = shopsWorkbook(shops, { site });
  const day = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10); // today in India
  return new Response(inPieces(file), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "content-disposition": `attachment; filename="shops-${day}.xlsx"`,
      "cache-control": "no-store",
    },
  });
}
