import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import OverdueList from "@/components/OverdueList";
import Pagination from "@/components/Pagination";
import { overduePage } from "@/lib/dealsOverdue";
import { can } from "@/lib/permissions";
import { requirePagePerm } from "@/lib/session";

export const metadata = { title: "Overdue payments · Admin · Review Booster" };
export const dynamic = "force-dynamic";

const pill = "rounded-full bg-stone-100 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-200";

const hrefFor = (n) => `/app/admin/deals/overdue${n > 1 ? `?page=${n}` : ""}`;

/** Shops on a fixed monthly advertising price whose payment date has passed. Paid ones leave the list; the list downloads as Excel or CSV. */
export default async function OverduePage({ searchParams }) {
  const me = await requirePagePerm("deals_billing");
  const { rows, count, rupees, page, pages, per } = await overduePage((await searchParams).page);
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-bold">Overdue payments</h1>
        <a href="/api/admin/deals/overdue?format=xlsx" className={pill} data-testid="overdue-xlsx">⬇ Excel</a>
        <a href="/api/admin/deals/overdue?format=csv" className={pill} data-testid="overdue-csv">⬇ CSV</a>
      </div>
      <p className="text-sm text-muted">Shops with a fixed monthly advertising price whose due date has passed. Customers still see these shops until you press “Stop showing”. Once a shop pays, mark it paid and it leaves this list.</p>
      <OverdueList rows={rows} count={count} rupees={rupees} canMark={can(me, "deals")} canStop={can(me, "plan")} />
      {pages > 1 && <Pagination page={page} pages={pages} total={count} pageSize={per} sizes={false} noun="shops" hrefFor={hrefFor} />}
    </div>
  );
}
