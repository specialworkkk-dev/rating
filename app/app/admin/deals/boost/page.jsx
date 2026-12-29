import AdminBoost from "@/components/AdminBoost";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import { adminBoosts, boostSummary, getBoostSettings } from "@/lib/boost";
import { requirePagePerm } from "@/lib/session";
import { boostOnCount, searchShops } from "@/lib/shopSearch";

export const metadata = { title: "Boost · Admin · Review Booster" };
export const dynamic = "force-dynamic";

/** Boost: shops pay to be shown first, or to put their own picture on the Nearby Deals banner. Prices, bookings and which shops have it. */
export default async function BoostAdminPage() {
  const me = await requirePagePerm("deals_billing");
  const [settings, summary, boosts, shops, onCount] = await Promise.all([
    getBoostSettings({ fresh: true }),
    boostSummary(),
    adminBoosts({ filter: "attention" }),
    searchShops("boost"),
    boostOnCount(),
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
          shops,
          onCount,
        }}
      />
    </div>
  );
}
