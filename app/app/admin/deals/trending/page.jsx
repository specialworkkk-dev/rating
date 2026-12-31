import Link from "next/link";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import GoingBoard from "@/components/GoingBoard";
import TrendingBoard from "@/components/TrendingBoard";
import { trendingReport } from "@/lib/trending";
import { goingReport } from "@/lib/trendingGoing";
import { btnSecondary, smallInputClass } from "@/components/ui";
import { cleanArea, cleanMinLive, cleanWindow, MAP_POINTS, WINDOWS } from "@/lib/trendingCore";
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
  const wanted = cleanArea(sp?.area);
  const [report, going] = await Promise.all([trendingReport({ days, minLive, removed, area: wanted }), goingReport({ days })]);
  const area = report.area?.key || "";
  const query = (o = {}) => {
    const a = o.area ?? area;
    return new URLSearchParams({ days: String(o.days ?? days), min: String(o.min ?? minLive), removed: (o.removed ?? removed) ? "1" : "0", ...(a ? { area: a } : {}) }).toString();
  };
  const href = (o) => `/app/admin/deals/trending?${query(o)}`;
  const quick = report.regions.slice(0, 8);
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
        The same product of different shops is one line: “Kashmiri apple”, “apple 1 kg” and “સફરજન” are all Apple, with everything added up. Ranked by points for each day it was listed:
        a like or a share is 1 point, a tap on Directions (the map) from the product is {MAP_POINTS} points, because that customer is ready to go and buy. A like taken back is subtracted; just opening a product is not counted. A new product starts near the average, so a few points in its first days don’t put it on top.
        Only products listed for at least {minLive} day{minLive === 1 ? "" : "s"} are ranked.
      </p>
      {report.regions.length > 1 && (
        <section className="space-y-2" aria-label="Area" data-testid="trend-areas">
          <nav className="flex flex-wrap items-center gap-1.5 text-sm">
            <span className="mr-1 text-stone-600">Area</span>
            <Link href={href({ area: "" })} className={pill(!area)} aria-current={!area ? "true" : undefined}>All areas</Link>
            {[...quick, ...(area && !quick.some((r) => r.key === area) ? [report.area] : [])].map((r) => (
              <Link key={r.key} href={href({ area: r.key })} className={pill(r.key === area)} aria-current={r.key === area ? "true" : undefined}>{r.label} ({r.shops})</Link>
            ))}
          </nav>
          {report.regions.length > quick.length && (
            <form className="flex flex-wrap items-center gap-2 text-sm">
              <input type="hidden" name="days" value={days} />
              <input type="hidden" name="min" value={minLive} />
              <input type="hidden" name="removed" value={removed ? "1" : "0"} />
              <select key={area} name="area" defaultValue={area} aria-label="Choose an area" className={`${smallInputClass} !w-60 max-w-full`} data-testid="trend-area-select">
                <option value="">All areas</option>
                {[...report.regions].sort((a, b) => a.label.localeCompare(b.label)).map((r) => <option key={r.key} value={r.key}>{r.label} ({r.shops})</option>)}
              </select>
              <button className={btnSecondary}>Show</button>
            </form>
          )}
          <p className="text-xs text-muted">The area is what the shop wrote. The number is how many shops there had a product in this period.</p>
        </section>
      )}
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
      <p className="flex flex-wrap gap-2">
        <a href={`/api/admin/deals/trending/export?kind=groups&${query()}`} download className="inline-block rounded-xl bg-white px-3.5 py-2 text-sm font-semibold ring-1 ring-stone-300 hover:bg-stone-50" data-testid="trend-download-all">
          ⬇ Download all products (CSV)
        </a>
        <a href={`/api/admin/deals/trending/export?kind=all&${query()}`} download className="inline-block rounded-xl bg-white px-3.5 py-2 text-sm font-semibold ring-1 ring-stone-300 hover:bg-stone-50" data-testid="trend-download-listings">
          ⬇ Each shop’s listing (CSV)
        </a>
      </p>
      <p className="text-xs text-muted" data-testid="trend-summary">
        {report.ranked} product{report.ranked === 1 ? "" : "s"} ranked{report.area ? ` in ${report.area.label}` : ""}, from {report.listings} listing{report.listings === 1 ? "" : "s"}{report.tooNew ? ` · ${report.tooNew} listed for less than ${minLive} day${minLive === 1 ? "" : "s"}, not ranked yet` : ""}.
        {" "}Products with no points yet are ranked at the bottom (the one listed longest ranks lowest).
      </p>
      {report.ranked === 0 ? (
        <p className="rounded-2xl bg-stone-100 px-4 py-8 text-center text-sm text-muted">No products to rank yet.</p>
      ) : (
        <TrendingBoard report={report} exportQuery={query()} />
      )}
      <p className="text-xs text-muted">Map taps: one person counts once a day per product. They are counted per product since 31 December 2026; before that the app only saved which shop, so older ones are not here. Directions tapped on a shop’s own page or card belong to no product, so they are only in the shop part below.</p>
      {report.area && <p className="text-xs text-muted">The part below is for all areas.</p>}
      <GoingBoard report={going} />
    </div>
  );
}
