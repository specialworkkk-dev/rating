import Link from "next/link";
import AdminReports from "@/components/AdminReports";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import Pagination from "@/components/Pagination";
import { fmtNum } from "@/lib/format";
import { getOpts } from "@/lib/nearbyOpts";
import { can } from "@/lib/permissions";
import { KEEP_REPORT_DAYS, REPORT_KINDS } from "@/lib/reportCore";
import { reportList } from "@/lib/reports";
import { requirePagePerm } from "@/lib/session";

export const metadata = { title: "Customer reports · Admin · Review Booster" };
export const dynamic = "force-dynamic";

const chip = (on) => `nb-hit inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ${on ? "bg-ink text-white ring-ink" : "bg-white text-stone-700 ring-stone-300 hover:ring-stone-500"}`;

/** What customers said is wrong in the Nearby Deals app ("Something is wrong" on a product or a shop). */
export default async function ReportsPage({ searchParams }) {
  const me = await requirePagePerm("deals");
  const sp = await searchParams;
  const show = sp.show === "solved" ? "solved" : "open";
  const kind = typeof sp.kind === "string" && Object.hasOwn(REPORT_KINDS, sp.kind) ? sp.kind : "";
  const [list, opts] = await Promise.all([reportList({ show, kind, page: Number.parseInt(sp.page, 10) || 1 }), getOpts({ fresh: true })]);

  const href = (to) => {
    const q = new URLSearchParams();
    const next = { show, kind, page: 1, ...to };
    if (next.show === "solved") q.set("show", "solved");
    if (next.kind) q.set("kind", next.kind);
    if (next.page > 1) q.set("page", String(next.page));
    return q.size ? `/app/admin/deals/reports?${q}` : "/app/admin/deals/reports";
  };
  const kinds = Object.entries(REPORT_KINDS).filter(([id]) => list.kinds[id] || id === kind);

  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <div>
        <h1 className="text-xl font-bold">Customer reports</h1>
        <p className="text-sm text-muted">
          What customers said is wrong, with “Something is wrong” in the Nearby Deals app. The same problem is one card, with how many customers said it. We don’t know who they are. Check it, put it right, then mark it as solved: if customers say it again, it comes back. A report not repeated for {KEEP_REPORT_DAYS} days deletes itself.
        </p>
        {!opts.report && <p className="mt-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200" data-testid="reports-off">The button is switched off, so customers don’t see it. Turn it on in <Link href="/app/admin/deals" className="font-semibold underline">Shops &amp; limits</Link> → Settings for all shops → New options.</p>}
      </div>
      <nav aria-label="Filter reports" className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Link href={href({ show: "open" })} aria-current={show === "open" ? "true" : undefined} className={chip(show === "open")}>Not solved ({fmtNum(list.open)})</Link>
          <Link href={href({ show: "solved" })} aria-current={show === "solved" ? "true" : undefined} className={chip(show === "solved")}>Solved ({fmtNum(list.solved)})</Link>
        </div>
        {(kinds.length > 1 || kind) && (
          <div className="flex flex-wrap gap-2">
            <Link href={href({ kind: "" })} aria-current={!kind ? "true" : undefined} className={chip(!kind)}>All</Link>
            {kinds.map(([id, k]) => (
              <Link key={id} href={href({ kind: id })} aria-current={kind === id ? "true" : undefined} className={chip(kind === id)}>
                <span aria-hidden="true">{k.icon}</span> {k.label} ({fmtNum(list.kinds[id] || 0)})
              </Link>
            ))}
          </div>
        )}
      </nav>
      <AdminReports rows={list.rows} solvedTab={show === "solved"} seeShops={can(me, "shops_view")} />
      <Pagination page={list.page} pages={list.pages} total={list.total} pageSize={list.pageSize} hrefFor={(n) => href({ page: n })} noun="reports" sizes={false} />
    </div>
  );
}
