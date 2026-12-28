import AdminSameBuilding from "@/components/AdminSameBuilding";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import { connectDB } from "@/lib/db";
import { requirePagePerm } from "@/lib/session";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

export const metadata = { title: "Same building · Admin · Review Booster" };
export const dynamic = "force-dynamic";

/** Many shops in one building: one pin for all of them, in one go. */
export default async function BuildingPage() {
  const me = await requirePagePerm("deals");
  await connectDB();
  const access = await DealsAccess.find({}).select("_id").lean();
  const docs = await Shop.find({ $or: [{ dealsLimit: { $gt: 0 } }, { _id: { $in: access.map((a) => a._id) } }] })
    .select("name dealsLocation")
    .sort({ "dealsLocation.area": 1, name: 1 })
    .limit(1500)
    .lean();
  const shops = docs.map((s) => ({
    id: String(s._id),
    name: s.name,
    area: s.dealsLocation?.area || "",
    loc: Number.isFinite(s.dealsLocation?.lat) ? { lat: s.dealsLocation.lat, lng: s.dealsLocation.lng, area: s.dealsLocation.area || "", address: s.dealsLocation.address || "" } : null,
  }));
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <h1 className="text-xl font-bold">Same building</h1>
      <p className="text-sm text-muted">When many shops stand in one building, each owner’s phone gives a slightly different pin. Tick the shops, give them one pin, and they all appear at the same place. Each shop keeps its own area, address, floor line and photos, so customers still find the right door.</p>
      <AdminSameBuilding shops={shops} capped={docs.length >= 1500} />
    </div>
  );
}
