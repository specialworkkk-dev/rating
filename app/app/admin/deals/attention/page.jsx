import AdminAttention from "@/components/AdminAttention";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import { attentionRows } from "@/lib/dealsAttention";
import { attentionView } from "@/lib/dealsAttentionCore";
import { requirePagePerm } from "@/lib/session";

export const metadata = { title: "Needs attention · Admin · Review Booster" };
export const dynamic = "force-dynamic";

/** Every shop in the Nearby Deals app that needs something: missing location, no products, plan ending, vendor stuck, fee late. */
export default async function AttentionPage() {
  const me = await requirePagePerm("deals");
  const first = attentionView(await attentionRows());
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <h1 className="text-xl font-bold">Needs attention</h1>
      <AdminAttention first={first} />
    </div>
  );
}
