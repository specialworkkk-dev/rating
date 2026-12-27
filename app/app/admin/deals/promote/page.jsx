import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import NearbyPromo from "@/components/NearbyPromo";
import { connectDB } from "@/lib/db";
import { getPosterBrand } from "@/lib/posterBrand";
import { requirePagePerm } from "@/lib/session";
import { siteUrl } from "@/lib/site";
import Shop from "@/models/Shop";

export const metadata = { title: "Share the Deals app · Admin · Review Booster" };
export const dynamic = "force-dynamic";

/** The admin makes an advertisement picture (with a QR code and the link) for the Nearby Deals app, and sends it. */
export default async function PromotePage() {
  const me = await requirePagePerm("deals");
  await connectDB();
  const origin = await siteUrl();
  const shops = await Shop.find({ dealsLimit: { $gt: 0 }, "dealsLocation.lat": { $exists: true } })
    .select("name slug dealsLocation.area brandNearbyPoster")
    .sort({ name: 1 })
    .limit(500)
    .lean();
  const brand = await getPosterBrand();
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <h1 className="text-xl font-bold">Share the Deals app</h1>
      <NearbyPromo origin={origin} shops={shops.map((s) => ({ slug: s.slug, name: s.name, area: s.dealsLocation?.area || "", brand: Boolean(s.brandNearbyPoster) }))} brand={{ text: brand.text, logo: brand.logo }} />
    </div>
  );
}
