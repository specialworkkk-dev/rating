import Link from "next/link";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import GoingBoard from "@/components/GoingBoard";
import TrendingBoard from "@/components/TrendingBoard";
import { trendingReport } from "@/lib/trending";
import { goingReport } from "@/lib/trendingGoing";
import { cleanMinLive, cleanWindow, WINDOWS } from "@/lib/trendingCore";
import { requirePagePerm } from "@/lib/session";

export const metadata = { title: "Trending products · Admin · Review Booster" };
export const dynamic = "force-dynamic";

const pill = (on) => `rounded-full px-3 py-1.5 text-sm font-medium ${on ? "bg-ink text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`;

/** Which products customers like and share most, in the middle, and least in the Nearby Deals app. */
export default async function TrendingPage({ searchParams }) {
  const me = await requirePagePerm("deals");
  const sp = await searchParams;
  const days = cleanWindow(sp?.days);
  const minLive = cleanMinLive(sp?.min);
  const removed = sp?.removed !== "0";
  const [report, going] = await Promise.all([trendingReport({ days, minLive, removed }), goingReport({ days })]);
  const href = (o) => {
    const q = new URLSearchParams({ days: String(o.days ?? days), min: String(o.min ?? minLive), removed: (o.removed ?? removed) ? "1" : "0" });
    return `/app/admin/deals/trending?${q}`;
  };
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-bold">Trending products</h1>
        <nav className="flex flex-wrap gap-1.5" aria-label="Period">
          {WINDOWS.map((d) => (
            <Link key={d} href={href({ days: d })} className={pill(d === days)} aria-current={d === days ? "true" : undefined} data-testid={`trend-days-${d}`}>
              Last {d} days
            </Link>
          ))}
        </nav>
      </div>
      <p className="text-sm text-muted">
        Ranked by likes + shares (clicks are not counted; a like taken back is subtracted), divided by the days the product was listed, so new products aren’t unfairly low.
        Only products listed for at least {minLive} day{minLive === 1 ? "" : "s"} are ranked.
      </p>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-stone-600">Listed at least</span>
        {[1, 3, 7].map((m) => (
          <Link key={m} href={href({ min: m })} className={pill(m === minLive)} data-testid={`trend-min-${m}`}>
            {m} day{m === 1 ? "" : "s"}
          </Link>
        ))}
        <span className="mx-1 hidden text-stone-300 sm:inline" aria-hidden="true">|</span>
        <Link href={href({ removed: !removed })} className={pill(removed)} data-testid="trend-removed">
          {removed ? "✓ " : ""}Include removed products
        </Link>
      </div>
      <p>
        <a href={`/api/admin/deals/trending/export?${new URLSearchParams({ kind: "all", days: String(days), min: String(minLive), removed: removed ? "1" : "0" })}`} download className="inline-block rounded-xl bg-white px-3.5 py-2 text-sm font-semibold ring-1 ring-stone-300 hover:bg-stone-50" data-testid="trend-download-all">
          ⬇ Download all products (CSV)
        </a>
      </p>
      <p className="text-xs text-muted" data-testid="trend-summary">
        {report.ranked} product{report.ranked === 1 ? "" : "s"} ranked{report.tooNew ? ` · ${report.tooNew} listed for less than ${minLive} day${minLive === 1 ? "" : "s"}, not ranked yet` : ""}.
        {" "}Products with no likes or shares yet are ranked at the bottom (the one listed longest ranks lowest).
      </p>
      {report.ranked === 0 ? (
        <p className="rounded-2xl bg-stone-100 px-4 py-8 text-center text-sm text-muted">No products to rank yet.</p>
      ) : (
        <TrendingBoard report={report} />
      )}
      <GoingBoard report={going} />
    </div>
  );
}
