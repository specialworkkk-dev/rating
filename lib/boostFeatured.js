// The "Featured shop" boosts running today, in the same shape as banner ads (so they ride along with the ads in /api/nearby and the home page).
// Kept apart from lib/boost.js so lib/ads.js can use it without a circular import.
import { istToday } from "@/lib/dealsCore";
import Boost from "@/models/Boost";

/** [{ id, feature: <shop address name>, startsOn, endsOn, area: {lat,lng,km} | null, order }]: paid, running today. Public fields only. */
export async function loadFeaturedItems() {
  const today = istToday();
  const docs = await Boost.find({ type: "featured", status: "paid", startsOn: { $lte: today }, endsOn: { $gte: today } })
    .select("shopSlug areaKm lat lng startsOn endsOn")
    .sort({ startsOn: 1, _id: 1 })
    .limit(100)
    .lean();
  return docs
    .filter((d) => d.shopSlug)
    .map((d) => ({
      id: String(d._id),
      feature: d.shopSlug,
      startsOn: d.startsOn,
      endsOn: d.endsOn,
      area: d.areaKm != null && Number.isFinite(d.lat) && Number.isFinite(d.lng) ? { lat: d.lat, lng: d.lng, km: d.areaKm } : null,
      order: 0,
    }));
}

/** Whether a featured boost is running today (used when a customer's view or tap is counted). */
export async function featuredIsLive(id) {
  const today = istToday();
  return Boolean(await Boost.exists({ _id: id, type: "featured", status: "paid", startsOn: { $lte: today }, endsOn: { $gte: today } }));
}
