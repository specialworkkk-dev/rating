import AdminAds from "@/components/AdminAds";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import { adminAds, adsEnabled } from "@/lib/ads";
import { istToday } from "@/lib/dealsCore";
import { imageStore } from "@/lib/imageStore";
import { requirePagePerm } from "@/lib/session";

export const metadata = { title: "Ads · Admin · Review Booster" };
export const dynamic = "force-dynamic";

/** Paid advertisement banners for the Nearby Deals app: set up, pause, preview and report. */
export default async function AdsPage() {
  const me = await requirePagePerm("deals");
  const [ads, on] = await Promise.all([adminAds(), adsEnabled()]);
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <h1 className="text-xl font-bold">Ads</h1>
      <AdminAds initial={ads} initialOn={on} today={istToday()} uploads={Boolean(imageStore())} />
    </div>
  );
}
