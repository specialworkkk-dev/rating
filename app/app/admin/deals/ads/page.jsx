import AdminAds from "@/components/AdminAds";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import { adminAds, adsEnabled } from "@/lib/ads";
import { connectDB } from "@/lib/db";
import { istToday } from "@/lib/dealsCore";
import { imageStore } from "@/lib/imageStore";
import { requirePagePerm } from "@/lib/session";
import Shop from "@/models/Shop";

export const metadata = { title: "Ads · Admin · Review Booster" };
export const dynamic = "force-dynamic";

const PLACES_MAX = 1500;

/** Paid advertisement banners for the Nearby Deals app: set up, pause, preview and report. */
export default async function AdsPage() {
  const me = await requirePagePerm("deals");
  const [ads, on] = await Promise.all([adminAds(), adsEnabled()]);
  // Shops that have a saved location: the admin can aim a banner at "around this shop" without typing numbers.
  await connectDB();
  const shops = await Shop.find({ dealsLimit: { $gt: 0 }, "dealsLocation.lat": { $exists: true } }).select("name slug dealsLocation").sort({ name: 1 }).limit(PLACES_MAX + 1).lean();
  const capped = shops.length > PLACES_MAX;
  const places = shops.slice(0, PLACES_MAX).filter((s) => Number.isFinite(s.dealsLocation?.lat) && Number.isFinite(s.dealsLocation?.lng)).map((s) => ({ id: String(s._id), name: s.name, area: s.dealsLocation.area || "", lat: s.dealsLocation.lat, lng: s.dealsLocation.lng }));
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <h1 className="text-xl font-bold">Ads</h1>
      <AdminAds initial={ads} initialOn={on} today={istToday()} uploads={Boolean(imageStore())} places={places} placesCapped={capped} />
    </div>
  );
}
