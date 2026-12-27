import AdminBoost from "@/components/AdminBoost";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import { adminBoosts, boostSummary, getBoostSettings } from "@/lib/boost";
import { connectDB } from "@/lib/db";
import { requirePagePerm } from "@/lib/session";
import Shop from "@/models/Shop";

export const metadata = { title: "Boost · Admin · Review Booster" };
export const dynamic = "force-dynamic";

/** Boost: shops pay to be shown first, or to put their own picture on the Nearby Deals banner. Prices, bookings and which shops have it. */
export default async function BoostAdminPage() {
  const me = await requirePagePerm("deals_billing");
  await connectDB();
  const [settings, summary, boosts, shops] = await Promise.all([
    getBoostSettings({ fresh: true }),
    boostSummary(),
    adminBoosts({ filter: "attention" }),
    Shop.find({ $or: [{ dealsLimit: { $gt: 0 } }, { boostOn: true }] })
      .select("name slug dealsLocation.area boostOn boostDiscountPct boostFree")
      .sort({ name: 1 })
      .limit(600)
      .lean(),
  ]);
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <h1 className="text-xl font-bold">Boost</h1>
      <AdminBoost
        initial={{
          cfg: settings.cfg,
          paused: settings.paused,
          summary,
          boosts,
          shops: shops.map((s) => ({ id: String(s._id), name: s.name, slug: s.slug, area: s.dealsLocation?.area || "", boostOn: Boolean(s.boostOn), discountPct: s.boostDiscountPct || 0, free: s.boostFree || 0 })),
        }}
      />
    </div>
  );
}
