// Paid advertisement banners in the Nearby Deals app: reading, counting and reporting (the database side). Rules live in lib/adsCore.js.
import { createHmac } from "node:crypto";
import { memoBody } from "@/lib/bodyMemo";
import { bulkUpsert } from "@/lib/bulk";
import { connectDB } from "@/lib/db";
import { listable, liveCard, loadShopCardsBySlug, plain } from "@/lib/deals";
import { istToday } from "@/lib/dealsCore";
import { publicAd } from "@/lib/adsCore";
import { pressSwitch } from "@/lib/offDaysCore";
import { featuredIsLive, loadFeaturedItems } from "@/lib/boostFeatured";
import { isShopOfferImage } from "@/lib/imageStore";
import AdCampaign from "@/models/AdCampaign";
import AdStat from "@/models/AdStat";
import AppSetting from "@/models/AppSetting";
import Shop from "@/models/Shop";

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
  const was = await AppSetting.findById("ads").select("adsOff adsOffs adsChangedAt").lean();
  const adsOffs = pressSwitch(was?.adsOffs, was?.adsOff, was?.adsChangedAt, !on); // the days they were off are given back to the shops that paid for one
  await AppSetting.updateOne({ _id: "ads" }, { $set: { adsOff: !on, adsOffs, adsChangedAt: new Date(), adsChangedBy: by } }, { upsert: true });
}

async function loadAds() {
  if (!(await adsEnabled())) return [];
  const today = istToday();
  const docs = await AdCampaign.find({ paused: { $ne: true }, startsOn: { $lte: today }, endsOn: { $gte: today } }).sort({ order: 1, createdAt: 1 }).limit(30).lean();
  const open = await openShops(docs);
  return docs.filter((d) => d.target?.kind !== "shop" || open.has(d.target.value)).map(publicAd).filter(Boolean);
}

/** Of the shops these banners open, the ones with a page to open (not paused, ended, removed or without Nearby Deals). */
async function openShops(docs) {
  const slugs = docs.filter((d) => d.target?.kind === "shop").map((d) => d.target.value);
  if (!slugs.length) return new Set();
  const shops = await Shop.find({ slug: { $in: slugs } }).select("slug status trialEndsAt paidUntil dealsLimit dealsLocation").lean();
  return new Set(shops.filter(listable).map((s) => s.slug));
}

// The shops that paid to be "featured" are not banners: they travel in their own list. (An older copy of the app expects a picture in every
// item of `ads`, so a featured item must never be mixed in there.) They are not tied to the banner master switch either: that switch is
// for banners, and a shop that has paid to be shown first keeps its place; Boost has its own pause for new requests.
// Each item carries its shop's own card: a featured shop is shown at the top whether or not it is in the list the customer happens to have
// (the list is the shops nearest to them, or the best of the city), and one with no live product has nothing to show, so it is left out.
async function loadFeatured() {
  const items = await loadFeaturedItems();
  const cards = new Map((await loadShopCardsBySlug(items.map((i) => i.feature))).map((c) => [c.slug, c]));
  return items.filter((i) => cards.has(i.feature)).map((i) => ({ ...i, card: cards.get(i.feature) }));
}

// Kept in this server's memory for half a minute (and dropped by the same switch as the shop list): the banners ride along with every answer
// of /api/nearby, searches included.
const KEEP_MS = 30_000;

/** The ads running now, for everyone (public fields only). Never throws: no banner is better than no app. */
export async function getAds() {
  try {
    const today = istToday();
    return JSON.parse(await memoBody("ads", KEEP_MS, loadAds)).filter((a) => a.endsOn >= today);
  } catch (err) {
    console.error("[ads] could not read the banners:", err?.message);
    return [];
  }
}

/** The featured shops as customers may have them now. */
function featuredNow(items) {
  const today = istToday();
  const out = [];
  for (const a of items) {
    if (a.endsOn < today) continue;
    const card = a.card ? liveCard(a.card) : null; // this copy may be a little old: drop a product that has ended, and a shop left with none
    if (card) out.push({ ...a, card });
  }
  return out;
}

/** The featured shops running now, for everyone: [{ id, feature (the shop's link name), startsOn, endsOn, area, order, card (the shop's card) }]. Never throws. */
export async function getFeatured() {
  try {
    return featuredNow(JSON.parse(await memoBody("featured", KEEP_MS, loadFeatured)));
  } catch (err) {
    console.error("[ads] could not read the featured shops:", err?.message);
    return [];
  }
}

// The same two, read from the database now, for the saved home page (see components/NearbyHome.jsx). They throw when the database doesn't answer.
export const getAdsFresh = async () => plain(await loadAds());
export const getFeaturedFresh = async () => featuredNow(plain(await loadFeatured()));

const idHash = (v) => createHmac("sha256", process.env.IP_HASH_SECRET || process.env.AUTH_SECRET || "dev-secret").update(`ads:${v}`).digest("base64url").slice(0, 22);
export const adWho = (v) => idHash(v);

const liveDates = (today) => ({ startsOn: { $lte: today }, endsOn: { $gte: today } });

// Which banners run today, kept half a minute in this server's memory (every phone reports the same few). One that isn't in it is looked up,
// so a banner switched on a moment ago is counted from its first view.
const liveIds = async (today) =>
  new Set(
    JSON.parse(
      await memoBody(`adids:${today}`, KEEP_MS, async () => {
        await connectDB();
        const [ads, boosts] = await Promise.all([AdCampaign.find({ paused: { $ne: true }, ...liveDates(today) }).select("_id").lean(), loadFeaturedItems()]);
        return [...ads.map((a) => String(a._id)), ...boosts.map((b) => b.id)];
      })
    )
  );

/** Of these banner ids (as customers' phones sent them), the ones running today. A paid "featured shop" boost counts the same way as a banner. */
export async function runningAds(ids) {
  const today = istToday();
  const live = await liveIds(today);
  const ok = await Promise.all(
    ids.map(async (id) => live.has(String(id).toLowerCase()) || Boolean(await AdCampaign.exists({ _id: id, paused: { $ne: true }, ...liveDates(today) })) || featuredIsLive(id))
  );
  return new Set(ids.filter((_, i) => ok[i]));
}

/** Add one view or tap to each of these running banners: [{ id, kind }]. (The once-a-day rule is applied by the caller.) */
export async function addAdCounts(events) {
  const day = istToday();
  const by = new Map(); // one record per banner per day: its views and taps go in together
  for (const { id, kind } of events) {
    const k = String(id).toLowerCase();
    if (!by.has(k)) by.set(k, {});
    const inc = by.get(k);
    const f = kind === "click" ? "clicks" : "views";
    inc[f] = (inc[f] || 0) + 1;
  }
  await bulkUpsert(AdStat, [...by].map(([id, $inc]) => ({ updateOne: { filter: { _id: `${id}:${day}` }, update: { $inc, $setOnInsert: { adId: id, day } }, upsert: true } })));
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
  const open = await openShops(docs);
  return docs.map((d) => ({
    id: String(d._id),
    closedShop: d.target?.kind === "shop" && !open.has(d.target.value), // not shown to customers while the shop has no page
    boost: Boolean(d.boostId), // a shop paid for it through Boost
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
