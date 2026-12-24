import mongoose from "mongoose";
import { adDays } from "@/lib/ads";
import { ctr } from "@/lib/adsCore";
import { connectDB } from "@/lib/db";
import { csvCell } from "@/lib/dealsBillingCore";
import { bad } from "@/lib/http";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireApiPerm } from "@/lib/session";
import AdCampaign from "@/models/AdCampaign";

export const dynamic = "force-dynamic";

/** One campaign's report, a row per day: views, taps and the share who tapped. For the advertiser. */
export async function GET(_req, { params }) {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  const rl = await rateLimit(`adsexport:${user.email}`, { limit: 60, windowMs: HOUR, failClosed: true });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid campaign");
  await connectDB();
  const ad = await AdCampaign.findById(id).select("title advertiser startsOn endsOn").lean();
  if (!ad) return bad("Campaign not found", 404);
  const days = (await adDays(id)).reverse();
  const v = days.reduce((n, d) => n + d.views, 0);
  const c = days.reduce((n, d) => n + d.clicks, 0);
  const lines = [
    ["Campaign", ad.title],
    ["Advertiser", ad.advertiser],
    ["Runs", `${ad.startsOn} to ${ad.endsOn}`],
    [],
    ["Day", "Views", "Taps", "Tap rate (%)"],
    ...days.map((d) => [d.day, d.views, d.clicks, ctr(d.views, d.clicks)]),
    ["Total", v, c, ctr(v, c)],
  ];
  const name = String(ad.advertiser).replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "campaign";
  return new Response(`\uFEFF${lines.map((l) => l.map(csvCell).join(",")).join("\r\n")}\r\n`, {
    headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "no-store", "content-disposition": `attachment; filename="ad-${name}.csv"` },
  });
}
