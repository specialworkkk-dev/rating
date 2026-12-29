import AdminSameBuilding from "@/components/AdminSameBuilding";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import { requirePagePerm } from "@/lib/session";
import { searchShops } from "@/lib/shopSearch";

export const metadata = { title: "Same building · Admin · Review Booster" };
export const dynamic = "force-dynamic";

/** Many shops in one building: one pin for all of them, in one go. */
export default async function BuildingPage() {
  const me = await requirePagePerm("deals");
  const [shops, pins] = await Promise.all([searchShops("building"), searchShops("pin")]);
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <h1 className="text-xl font-bold">Same building</h1>
      <p className="text-sm text-muted">When many shops stand in one building, each owner’s phone gives a slightly different pin. Tick the shops, give them one pin, and they all appear at the same place. Each shop keeps its own area, address, floor line and photos, so customers still find the right door.</p>
      <AdminSameBuilding shops={shops} pins={pins} />
    </div>
  );
}
