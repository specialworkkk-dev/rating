import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import FeeActions from "@/components/FeeActions";
import Link from "next/link";
import Pagination from "@/components/Pagination";
import { btnSecondary, card, smallInputClass } from "@/components/ui";
import { addMonths, describe, fmtRs, isMonthKey } from "@/lib/dealsBillingCore";
import { monthReport, withItems } from "@/lib/dealsBillingReport";
import { istToday } from "@/lib/dealsCore";
import { feeDesk } from "@/lib/feeDesk";
import { can } from "@/lib/permissions";
import { requirePagePerm } from "@/lib/session";

export const metadata = { title: "Deals billing · Admin · Review Booster" };
export const dynamic = "force-dynamic";

const monthName = (m) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-15T00:00:00Z`));
const dayName = (k) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${k}T00:00:00Z`));
const pill = "rounded-full bg-stone-100 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-200";

const PER = 50; // shops on one page of each of the two lists
const onPage = (list, wanted) => {
  const pages = Math.max(1, Math.ceil(list.length / PER));
  const page = Math.min(Math.max(1, Math.floor(Number(wanted)) || 1), pages);
  return { page, pages, total: list.length, rows: list.slice((page - 1) * PER, page * PER) };
};

/** What each shop owes for Nearby Deals: products × days × price, for any month. Payment is collected outside the app. */
export default async function DealsBillingPage({ searchParams }) {
  const me = await requirePagePerm("deals_billing");
  const q = await searchParams;
  const thisMonth = istToday().slice(0, 7);
  const month = isMonthKey(q?.month) && q.month <= thisMonth ? q.month : thisMonth;
  const r = await monthReport(month);
  // The totals are over every shop; the two lists are shown 50 shops at a time, each with its own page number in the address.
  const word = typeof q?.shop === "string" ? q.shop.trim().slice(0, 80) : "";
  const flat = onPage(word ? r.flat.filter((f) => f.name.toLowerCase().includes(word.toLowerCase())) : r.flat, q?.fixed);
  const desk = await feeDesk(flat.rows.map((f) => f.shopId));
  const stopped = r.flat.filter((f) => f.stopped).length;
  const list = onPage(r.rows, q?.page);
  const shown = await withItems(list.rows, r);
  const hrefFor = (page, fixed) => `/app/admin/deals/billing?${new URLSearchParams({ month, ...(word ? { shop: word } : {}), ...(page > 1 ? { page } : {}), ...(fixed > 1 ? { fixed } : {}) })}`;
  const prev = addMonths(month, -1);
  const next = addMonths(month, 1);

  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <h1 className="text-xl font-bold">Deals billing</h1>

      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/app/admin/deals/billing?month=${prev}`} className={pill}>‹ {monthName(prev)}</Link>
        <p className="px-2 text-lg font-bold">{monthName(month)}</p>
        {next <= thisMonth && <Link href={`/app/admin/deals/billing?month=${next}`} className={pill}>{monthName(next)} ›</Link>}
        <span className="ml-auto flex gap-2">
          <a href={`/api/admin/deals/billing?month=${month}`} className={pill}>⬇ CSV: per shop</a>
          <a href={`/api/admin/deals/billing?month=${month}&detail=1`} className={pill}>⬇ CSV: per product</a>
        </span>
      </div>

      <section className={`${card} space-y-1`}>
        <p className="text-3xl font-bold">{fmtRs(r.total.paise)}</p>
        <p className="text-sm text-muted">
          {r.total.products} product{r.total.products === 1 ? "" : "s"} · {r.total.days} product-day{r.total.days === 1 ? "" : "s"} · {r.rows.length} shop{r.rows.length === 1 ? "" : "s"}
        </p>
        {r.open && <p className="text-xs text-amber-800">This month is not over. Days are counted up to today ({dayName(r.end)}), so the amount grows each day.</p>}
      </section>

      {r.flat.length > 0 && (
        <section className={`${card} space-y-2`} data-testid="flat-fees">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-semibold">Fixed monthly prices{month !== thisMonth && <span className="block text-xs font-normal text-muted">As they are today, not as they were that month.</span>}</h2>
            <p className="text-lg font-bold">{fmtRs(r.flatTotal)} <span className="text-xs font-normal text-muted">a month</span></p>
          </div>
          {stopped > 0 && <p className="text-xs text-muted">{stopped} shop{stopped === 1 ? " is" : "s are"} not shown to customers now and not counted in this amount.</p>}
          <form className="flex flex-wrap gap-2">
            <input type="hidden" name="month" value={month} />
            <input name="shop" defaultValue={word} placeholder="Shop name" aria-label="Shop name" className={`${smallInputClass} !w-56`} />
            <button className={btnSecondary}>Search</button>
          </form>
          {flat.total === 0 && <p className="py-3 text-sm text-muted">No shop with that name.</p>}
          <ul className="divide-y divide-stone-100 text-sm">
            {flat.rows.map((f) => (
              <li key={f.shopId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3" data-testid="flat-row">
                <Link href={`/app/admin/shops/${f.shopId}?tab=lari`} className="min-w-0 flex-1 font-medium underline">{f.name}</Link>
                <span className="font-bold">{fmtRs(Math.round(f.fee * 100))}</span>
                {!f.stopped && <span className={f.state === "late" ? "font-semibold text-red-700" : f.state === "soon" || f.state === "today" ? "font-semibold text-amber-800" : "text-muted"}>
                  {f.due ? `due ${dayName(f.due)}${f.state === "late" ? ` · ${-f.days} day${f.days === -1 ? "" : "s"} late` : f.state === "today" ? " · today" : ""}` : "no due date"}
                </span>}
                {desk.get(f.shopId) && <FeeActions d={desk.get(f.shopId)} canMark={can(me, "deals")} canStop={can(me, "plan")} />}
              </li>
            ))}
          </ul>
          {flat.pages > 1 && <Pagination page={flat.page} pages={flat.pages} total={flat.total} pageSize={PER} sizes={false} noun="shops" hrefFor={(n) => hrefFor(list.page, n)} />}
        </section>
      )}

      {r.rows.length === 0 ? (
        r.flat.length > 0 ? null : <p className="rounded-2xl bg-stone-100 px-4 py-8 text-center text-sm text-muted">No products were listed this month.</p>
      ) : (
        <ul className="space-y-3">
          {shown.map((row) => (
            <li key={row.shopId} className={`${card} !p-4`}>
              <details>
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1">
                  <span className="min-w-0 flex-1 font-semibold">{row.name}</span>
                  <span className="text-xl font-bold">{fmtRs(row.paise)}</span>
                  <span className="w-full text-sm text-muted">{describe(row)}</span>
                </summary>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[30rem] text-left text-sm">
                    <thead className="text-xs text-stone-600 uppercase">
                      <tr>
                        <th className="py-1 pr-3">Product</th>
                        <th className="py-1 pr-3">Listed</th>
                        <th className="py-1 pr-3">Last day</th>
                        <th className="py-1 pr-3 text-right">Days</th>
                        <th className="py-1 pr-3 text-right">₹/day</th>
                        <th className="py-1 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {row.items.map((i, n) => (
                        <tr key={n}>
                          <td className="py-1 pr-3">{i.name || "—"}</td>
                          <td className="py-1 pr-3">{dayName(i.from)}</td>
                          <td className="py-1 pr-3">{dayName(i.to)}</td>
                          <td className="py-1 pr-3 text-right">{i.days}</td>
                          <td className="py-1 pr-3 text-right">{fmtRs(Math.round(i.price * 100))}</td>
                          <td className="py-1 text-right font-medium">{fmtRs(Math.round(i.price * 100) * i.days)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      {list.pages > 1 && <Pagination page={list.page} pages={list.pages} total={list.total} pageSize={PER} sizes={false} noun="shops" hrefFor={(n) => hrefFor(n, flat.page)} />}
      <p className="text-xs text-muted">A day is charged for each India calendar day a product is on the app, including the day it was added. A product removed early stops being charged from the next day. Days the product was hidden by you, or its shop was off (paused, plan ended, or Nearby Deals switched off for it), are not charged. Payment is collected outside the app.</p>
    </div>
  );
}
