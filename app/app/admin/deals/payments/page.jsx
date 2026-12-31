import Link from "next/link";
import AdminSubTabs from "@/components/AdminSubTabs";
import { DEALS_TABS, visibleTabs } from "@/components/adminTabs";
import FeeActions from "@/components/FeeActions";
import Pagination from "@/components/Pagination";
import { PaidBefore, RemovePayment } from "@/components/PaymentParts";
import { btnSecondary, card, smallInputClass } from "@/components/ui";
import { addMonths, fmtRs, isMonthKey } from "@/lib/dealsBillingCore";
import { istToday } from "@/lib/dealsCore";
import { feeDesk, paymentsOf, paymentsOverview } from "@/lib/feeDesk";
import { dayText } from "@/lib/feeMessage";
import { can } from "@/lib/permissions";
import { requirePagePerm } from "@/lib/session";

export const metadata = { title: "Payments · Admin · Review Booster" };
export const dynamic = "force-dynamic";

const PER = 50;
const VIEWS = [
  ["", "Who paid again"],
  ["list", "Payments"],
  ["shops", "Months paid"],
];
const pill = "rounded-full bg-stone-100 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-200";
const monthName = (m) => new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-15T00:00:00Z`));
const rs = (n) => fmtRs(Math.round(n * 100));
const nth = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th"}`;
const shops = (n) => `${n} shop${n === 1 ? "" : "s"}`;
const KIND = { part: "Used days of a stopped shop", return: "Money given back" };
const hrefOf = (o) => {
  const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v && v !== 1)).toString();
  return `/app/admin/deals/payments${s ? `?${s}` : ""}`;
};
const onPage = (list, wanted) => {
  const pages = Math.max(1, Math.ceil(list.length / PER));
  const page = Math.min(Math.max(1, Math.floor(Number(wanted)) || 1), pages);
  return { page, pages, total: list.length, rows: list.slice((page - 1) * PER, page * PER) };
};

/** What the shops on a fixed monthly price paid, and how many of them pay again. */
export default async function PaymentsPage({ searchParams }) {
  const me = await requirePagePerm("deals_billing");
  const q = await searchParams;
  const view = VIEWS.some(([k]) => k && k === q.view) ? q.view : "";
  return (
    <div className="space-y-5">
      <AdminSubTabs tabs={visibleTabs(me, DEALS_TABS)} />
      <h1 className="text-xl font-bold">Payments</h1>
      <nav className="flex flex-wrap gap-2" aria-label="Payments views">
        {VIEWS.map(([k, label]) => (
          <Link key={k} href={hrefOf({ view: k })} aria-current={k === view ? "page" : undefined} className={k === view ? "rounded-full bg-ink px-3 py-1.5 text-sm font-semibold text-white" : pill}>{label}</Link>
        ))}
      </nav>
      {view === "list" ? <List q={q} me={me} /> : view === "shops" ? <Months q={q} me={me} /> : <Again q={q} me={me} />}
    </div>
  );
}

async function Again({ q, me }) {
  const { steps, lost, lostGone } = await paymentsOverview();
  if (!steps.length)
    return (
      <p className="rounded-2xl bg-stone-100 px-4 py-8 text-center text-sm text-muted" data-testid="no-payments">
        No payments yet. Each time you press “Mark paid” in Billing or Overdue, the payment is kept here. For shops that paid before this page existed, type the number of months under “Months paid”.
      </p>
    );
  const first = steps[0];
  const over = first.again + first.no;
  const list = onPage(lost, q.page);
  const desk = await feeDesk(list.rows.map((r) => r.id));
  return (
    <>
      <section className={`${card} space-y-3`} data-testid="again">
        <p className="text-lg leading-snug font-bold">
          {over ? `Of ${shops(over)} whose first paid month is over, ${first.again} paid again (${first.percent}%).` : `${shops(first.paid)} paid the first month. None of those months is over yet.`}
        </p>
        {over > 0 && first.waiting > 0 && <p className="text-sm text-muted">{shops(first.waiting)} more {first.waiting === 1 ? "is" : "are"} still in the first paid month.</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm tabular-nums">
            <thead className="text-xs text-stone-600">
              <tr>
                <th className="py-1 pr-2">Month</th>
                <th className="px-1 py-1 text-right">Paid it</th>
                <th className="px-1 py-1 text-right">Paid the next</th>
                <th className="px-1 py-1 text-right">Did not</th>
                <th className="px-1 py-1 text-right">Not over yet</th>
                <th className="py-1 pl-1 text-right">Paid again</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {steps.map((s) => (
                <tr key={s.n}>
                  <th scope="row" className="py-1.5 pr-2 font-medium">{nth(s.n)}</th>
                  <td className="px-1 text-right">{s.paid}</td>
                  <td className="px-1 text-right">{s.again}</td>
                  <td className="px-1 text-right">{s.no}</td>
                  <td className="px-1 text-right">{s.waiting}</td>
                  <td className="pl-1 text-right font-bold">{s.percent == null ? "–" : `${s.percent}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="font-semibold">Paid before, but not again ({lost.length})</h2>
        {lostGone > 0 && <p className="text-sm text-muted">{shops(lostGone)} that did not pay again {lostGone === 1 ? "was" : "were"} deleted, so {lostGone === 1 ? "it is" : "they are"} counted above but not listed.</p>}
        {lost.length === 0 && <p className="rounded-2xl bg-emerald-50 px-4 py-6 text-center text-sm font-medium text-emerald-800">Nobody to call. ✅</p>}
        <ul className="space-y-3">
          {list.rows.map((r) => {
            const d = desk.get(r.id);
            return (
              <li key={r.id} className={`${card} space-y-2 !p-4`} data-testid="lost-row">
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
                  <Link href={`/app/admin/shops/${r.id}?tab=lari`} className="min-w-0 flex-1 font-semibold underline max-sm:basis-full">{r.name}</Link>
                  <span>paid {r.paid} month{r.paid === 1 ? "" : "s"}</span>
                  {r.due && !r.stopped && <span className="font-semibold text-red-700">was due {dayText(r.due)}</span>}
                </div>
                {d && (d.phone ? <a href={`tel:${d.phone.replace(/[^\d+]/g, "")}`} className="text-sm underline">📞 {d.contact ? `${d.contact}, ` : ""}{d.phone}</a> : <p className="text-sm text-muted">no phone saved</p>)}
                {d && d.fee > 0 && <FeeActions d={d} canMark={can(me, "deals")} canStop={can(me, "plan")} />}
              </li>
            );
          })}
        </ul>
        {list.pages > 1 && <Pagination page={list.page} pages={list.pages} total={list.total} pageSize={PER} sizes={false} noun="shops" hrefFor={(n) => hrefOf({ page: n })} />}
      </section>
    </>
  );
}

async function List({ q, me }) {
  const thisMonth = istToday().slice(0, 7);
  const month = isMonthKey(q.month) && q.month <= thisMonth ? q.month : thisMonth;
  const r = await paymentsOf(month, q.page, PER);
  const next = addMonths(month, 1);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={hrefOf({ view: "list", month: addMonths(month, -1) })} className={pill}>‹ {monthName(addMonths(month, -1))}</Link>
        <p className="px-2 text-lg font-bold">{monthName(month)}</p>
        {next <= thisMonth && <Link href={hrefOf({ view: "list", month: next })} className={pill}>{monthName(next)} ›</Link>}
      </div>
      <section className={`${card} space-y-1`} data-testid="payments-total">
        <p className="text-3xl font-bold">{rs(r.in - r.out)}</p>
        <p className="text-sm text-muted">{r.out > 0 ? `${rs(r.in)} came in, ${rs(r.out)} was given back. ` : ""}Boosts are not in this amount.</p>
      </section>
      {r.total === 0 ? (
        <p className="rounded-2xl bg-stone-100 px-4 py-8 text-center text-sm text-muted">No payments were marked in this month.</p>
      ) : (
        <ul className={`${card} divide-y divide-stone-100 !py-2`}>
          {r.rows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm" data-testid="payment-row">
              <span className="min-w-0 flex-1 max-sm:basis-full">
                {p.shopId ? <Link href={`/app/admin/shops/${p.shopId}?tab=lari`} className="font-medium underline">{p.name}</Link> : <span className="text-muted">{p.name}</span>}
                <span className="block text-xs text-muted">
                  {KIND[p.kind] || (p.months > 1 ? `${nth(p.month - p.months + 1)} to ${nth(p.month)} month` : `${nth(p.month)} month`)}
                  {p.from && p.to && ` · from ${dayText(p.from)}, next due ${dayText(p.to)}`}
                  {p.by && ` · marked by ${p.by}`}
                </span>
              </span>
              <span className="text-muted">{dayText(p.on)}</span>
              <span className={`font-bold ${p.kind === "return" ? "text-red-700" : ""}`}>{p.kind === "return" ? "−" : ""}{rs(p.amount)}</span>
              {can(me, "deals") && p.shopId && <RemovePayment id={p.id} name={p.name} amount={p.amount} kind={p.kind} />}
            </li>
          ))}
        </ul>
      )}
      {r.pages > 1 && <Pagination page={r.page} pages={r.pages} total={r.total} pageSize={PER} sizes={false} noun="payments" hrefFor={(n) => hrefOf({ view: "list", month, page: n })} />}
    </>
  );
}

async function Months({ q, me }) {
  const { shops: all } = await paymentsOverview();
  const word = typeof q.q === "string" ? q.q.trim().slice(0, 80) : "";
  const list = onPage(word ? all.filter((s) => s.name.toLowerCase().includes(word.toLowerCase())) : all, q.page);
  return (
    <section className="space-y-3">
      <p className="text-sm text-muted">Payments are counted from the day this page started. If a shop had already paid some months before that, type how many, so “Who paid again” is right. Do not count the free month.</p>
      <form className="flex flex-wrap gap-2">
        <input type="hidden" name="view" value="shops" />
        <input name="q" defaultValue={word} placeholder="Shop name" aria-label="Shop name" className={`${smallInputClass} !w-56`} />
        <button className={btnSecondary}>Search</button>
      </form>
      {list.total === 0 ? (
        <p className="rounded-2xl bg-stone-100 px-4 py-8 text-center text-sm text-muted">{word ? "No shop with that name." : "No shop has a fixed monthly price yet."}</p>
      ) : (
        <ul className={`${card} divide-y divide-stone-100 !py-2`}>
          {list.rows.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-sm" data-testid="months-row">
              <Link href={`/app/admin/shops/${s.id}?tab=lari`} className="min-w-0 flex-1 font-medium underline max-sm:basis-full">{s.name}</Link>
              <span>{s.paid} month{s.paid === 1 ? "" : "s"} paid{s.before > 0 && s.recorded > 0 ? ` (${s.before} before + ${s.recorded} here)` : ""}</span>
              {can(me, "deals") && (
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted">Paid before:</span>
                  <PaidBefore key={s.before} id={s.id} name={s.name} months={s.before} />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {list.pages > 1 && <Pagination page={list.page} pages={list.pages} total={list.total} pageSize={PER} sizes={false} noun="shops" hrefFor={(n) => hrefOf({ view: "shops", q: word, page: n })} />}
    </section>
  );
}
