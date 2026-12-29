import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import NearbyPromo from "@/components/NearbyPromo";
import { getPosterBrand } from "@/lib/posterBrand";
import { requirePagePerm } from "@/lib/session";
import { siteUrl } from "@/lib/site";
import { searchShops } from "@/lib/shopSearch";

export const metadata = { title: "Share the Deals app · Admin · Review Booster" };
export const dynamic = "force-dynamic";

/** The admin makes an advertisement picture (with a QR code and the link) for the Nearby Deals app, and sends it. */
export default async function PromotePage() {
  const me = await requirePagePerm("deals");
  const [origin, shops, brand] = await Promise.all([siteUrl(), searchShops("share"), getPosterBrand()]);
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <h1 className="text-xl font-bold">Share the Deals app</h1>
      <NearbyPromo origin={origin} shops={shops} brand={{ text: brand.text, logo: brand.logo }} />
    </div>
  );
}
