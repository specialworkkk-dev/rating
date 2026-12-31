import Link from "next/link";
import AdminErrors from "@/components/AdminErrors";
import AdminSubTabs from "@/components/AdminSubTabs";
import { SERVICES_TABS, visibleTabs } from "@/components/adminTabs";
import Pagination from "@/components/Pagination";
import { errorList } from "@/lib/errorLog";
import { ERROR_APPS, KEEP_ERROR_DAYS } from "@/lib/errorLogCore";
import { fmtNum } from "@/lib/format";
import { requirePagePerm } from "@/lib/session";

export const metadata = { title: "Errors · Admin · Review Booster" };
export const dynamic = "force-dynamic";

const chip = (on) => `nb-hit inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ${on ? "bg-ink text-white ring-ink" : "bg-white text-stone-700 ring-stone-300 hover:ring-stone-500"}`;

/** Everything that went wrong in the app in the last 30 days, one row per kind of error. */
export default async function ErrorsPage({ searchParams }) {
  const me = await requirePagePerm("services");
  const sp = await searchParams;
  const show = sp.show === "solved" ? "solved" : "open";
  const app = typeof sp.app === "string" && Object.hasOwn(ERROR_APPS, sp.app) ? sp.app : "";
  const readAt = new Date().toISOString();
  const list = await errorList({ show, app, page: Number.parseInt(sp.page, 10) || 1 });

  const href = (to) => {
    const q = new URLSearchParams();
    const next = { show, app, page: 1, ...to };
    if (next.show === "solved") q.set("show", "solved");
    if (next.app) q.set("app", next.app);
    if (next.page > 1) q.set("page", String(next.page));
    return q.size ? `/app/admin/errors?${q}` : "/app/admin/errors";
  };
  const apps = Object.entries(ERROR_APPS).filter(([id]) => list.apps[id] || id === app);

  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, SERVICES_TABS)} />
      <div>
        <h1 className="text-xl font-bold">Errors</h1>
        <p className="text-sm text-muted">
          What went wrong in the app, on the server and on people’s phones. The same error is one row, with how often it happened. No names, phone numbers or messages are kept. An error not seen for {KEEP_ERROR_DAYS} days deletes itself.
        </p>
      </div>
      <nav aria-label="Filter errors" className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <Link href={href({ show: "open" })} aria-current={show === "open" ? "true" : undefined} className={chip(show === "open")}>Not solved ({fmtNum(list.open)})</Link>
          <Link href={href({ show: "solved" })} aria-current={show === "solved" ? "true" : undefined} className={chip(show === "solved")}>Solved ({fmtNum(list.solved)})</Link>
        </div>
        {(apps.length > 1 || app) && (
          <div className="flex flex-wrap gap-2">
            <Link href={href({ app: "" })} aria-current={!app ? "true" : undefined} className={chip(!app)}>All apps</Link>
            {apps.map(([id, a]) => (
              <Link key={id} href={href({ app: id })} aria-current={app === id ? "true" : undefined} className={chip(app === id)}>
                <span aria-hidden="true">{a.icon}</span> {a.label} ({fmtNum(list.apps[id] || 0)})
              </Link>
            ))}
          </div>
        )}
      </nav>
      <AdminErrors key={`${show}-${app}-${list.page}-${readAt}`} rows={list.rows} readAt={readAt} canSolveAll={show === "open" && !app && list.open > 1} open={list.open} solvedTab={show === "solved"} />
      <Pagination page={list.page} pages={list.pages} total={list.total} pageSize={list.pageSize} hrefFor={(n) => href({ page: n })} noun="errors" sizes={false} />
    </div>
  );
}
