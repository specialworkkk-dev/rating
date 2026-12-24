// Paid advertisement banners in the Nearby Deals app: reading, counting and reporting (the database side). Rules live in lib/adsCore.js.
import { createHmac } from "node:crypto";
import { unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { NEARBY_TAG } from "@/lib/deals";
import { istToday } from "@/lib/dealsCore";
import { publicAd } from "@/lib/adsCore";
import { isShopOfferImage } from "@/lib/imageStore";
import AdCampaign from "@/models/AdCampaign";
import AdStat from "@/models/AdStat";
import AppSetting from "@/models/AppSetting";

// Uploaded ad pictures live in one shared folder (an ad's address is not known until it is saved): ads/<this id>/<file>.
export const AD_FOLDER_ID = "a".repeat(24);
export const isAdImage = (url) => isShopOfferImage(url, AD_FOLDER_ID, "ads");

/** The master switch: true unless the admin switched all banners off. */
export async function adsEnabled() {
  await connectDB();
  const d = await AppSetting.findById("ads").select("adsOff").lean();
  return !d?.adsOff;
}

export async function setAdsEnabled(on, by) {
  await connectDB();
  await AppSetting.updateOne({ _id: "ads" }, { $set: { adsOff: !on, adsChangedAt: new Date(), adsChangedBy: by } }, { upsert: true });
}

async function loadAds() {
  if (!(await adsEnabled())) return [];
  const today = istToday();
  const docs = await AdCampaign.find({ paused: { $ne: true }, startsOn: { $lte: today }, endsOn: { $gte: today } }).sort({ order: 1, createdAt: 1 }).limit(30).lean();
  return docs.map(publicAd).filter(Boolean);
}

// Same freshness (and the same switch that clears it) as the shop list: the banner rides along with /api/nearby and the page.
const adsAll = unstable_cache(loadAds, ["ads-live-v1"], { revalidate: 30, tags: [NEARBY_TAG] });

/** The ads running now, for everyone (public fields only). Never throws: no banner is better than no app. */
export async function getAdsCached() {
  try {
    const today = istToday();
    return (await adsAll()).filter((a) => a.endsOn >= today);
  } catch (err) {
    console.error("[ads] could not read the banners:", err?.message);
    return [];
  }
}

const idHash = (v) => createHmac("sha256", process.env.IP_HASH_SECRET || process.env.AUTH_SECRET || "dev-secret").update(`ads:${v}`).digest("base64url").slice(0, 22);
export const adWho = (v) => idHash(v);

/** Count one view or tap of a banner that is running today. Returns whether it exists (the once-a-day rule is applied by the caller). */
export async function recordAdEvent({ id, kind }) {
  await connectDB();
  const today = istToday();
  const ad = await AdCampaign.findOne({ _id: id, paused: { $ne: true }, startsOn: { $lte: today }, endsOn: { $gte: today } }).select("_id").lean();
  if (!ad) return false;
  await AdStat.updateOne({ _id: `${ad._id}:${today}` }, { $inc: { [kind === "click" ? "clicks" : "views"]: 1 }, $setOnInsert: { adId: ad._id, day: today } }, { upsert: true }).catch(async (e) => {
    if (e?.code !== 11000) throw e;
    await AdStat.updateOne({ _id: `${ad._id}:${today}` }, { $inc: { [kind === "click" ? "clicks" : "views"]: 1 } });
  });
  return true;
}

/** Views and taps per campaign, all time: { [id]: { views, clicks } }. */
export async function adTotals() {
  await connectDB();
  const rows = await AdStat.aggregate([{ $group: { _id: "$adId", views: { $sum: "$views" }, clicks: { $sum: "$clicks" } } }]);
  const out = {};
  for (const r of rows) out[String(r._id)] = { views: r.views, clicks: r.clicks };
  return out;
}

/** One campaign's days, newest first. */
export async function adDays(id) {
  await connectDB();
  const rows = await AdStat.find({ adId: id }).sort({ day: -1 }).limit(400).lean();
  return rows.map((r) => ({ day: r.day, views: r.views || 0, clicks: r.clicks || 0 }));
}

/** The admin's list: every campaign with its figures. */
export async function adminAds() {
  await connectDB();
  const [docs, totals] = await Promise.all([AdCampaign.find({}).sort({ createdAt: -1 }).limit(300).lean(), adTotals()]);
  return docs.map((d) => ({
    id: String(d._id),
    title: d.title,
    advertiser: d.advertiser,
    image: d.image || "",
    imageHi: d.imageHi || "",
    imageGu: d.imageGu || "",
    target: { kind: d.target?.kind || "link", value: d.target?.value || "", text: d.target?.text || "" },
    startsOn: d.startsOn,
    endsOn: d.endsOn,
    area: d.area && Number.isFinite(d.area.km) ? { lat: d.area.lat, lng: d.area.lng, km: d.area.km } : null,
    paused: Boolean(d.paused),
    order: d.order || 0,
    price: d.price ?? null,
    paid: Boolean(d.paid),
    views: totals[String(d._id)]?.views || 0,
    clicks: totals[String(d._id)]?.clicks || 0,
  }));
}
