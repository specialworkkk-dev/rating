import AdminNewVendor from "@/components/AdminNewVendor";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import { can } from "@/lib/permissions";
import { requirePagePerm } from "@/lib/session";
import { siteUrl } from "@/lib/site";
import { getSupportPhone } from "@/lib/supportPhone";

export const metadata = { title: "Add lari vendor · Admin · Review Booster" };
export const dynamic = "force-dynamic";

/** One screen to add a lari wala (hand cart, small shop): shop, phone, place, limit, monthly price and password link, in one go. */
export default async function NewVendorPage() {
  const me = await requirePagePerm("deals");
  const [supportPhone, origin] = await Promise.all([getSupportPhone().catch(() => ""), siteUrl()]);
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <h1 className="text-xl font-bold">Add lari vendor</h1>
      {can(me, "shops_edit") && can(me, "plan") ? (
        <AdminNewVendor supportPhone={supportPhone} origin={origin} />
      ) : (
        <p role="alert" className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900 ring-1 ring-amber-200">Adding a vendor needs the “Add & edit shops” and “Plan & payment” permissions as well. Ask the main admin to give them to you.</p>
      )}
    </div>
  );
}
