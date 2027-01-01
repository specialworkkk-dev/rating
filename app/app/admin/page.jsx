import Link from "next/link";
import AdminShopFilters from "@/components/AdminShopFilters";
import Pagination from "@/components/Pagination";
import StatusBadge from "@/components/StatusBadge";
import SupportPhoneRow from "@/components/SupportPhoneRow";
import { btnPrimary, btnSecondary, card, fmtDate } from "@/components/ui";
import { can } from "@/lib/permissions";
import { requirePagePerm } from "@/lib/session";
import { fmtNum } from "@/lib/format";
import { formatINR } from "@/lib/pricing";
import { telHref } from "@/lib/phone";
import { adminShopsPage } from "@/lib/adminHome";
import { readView } from "@/lib/adminShopsCore";
import { openErrors } from "@/lib/errorLog";
import { DELETE_REMINDER_DAYS, DELETE_WITHIN_DAYS } from "@/lib/deleteShop";
import { openReports } from "@/lib/reports";
import { getServiceAlerts } from "@/lib/services";
import { getSupportInfo } from "@/lib/supportPhone";

export const metadata = { title: "Admin · Review Booster" };

export default async function AdminHome({ searchParams }) {
  const me = await requirePagePerm("shops_view");
  const sp = await searchParams;
  // Search, status, sort and page work over every shop; only the shops on the open page are read in full (lib/adminHome.js).
  const view = readView(sp);
  const { q, status, sort, pageSize } = view;
  const [list, serviceAlerts, support, errors, reports] = await Promise.all([adminShopsPage(view), getServiceAlerts(), getSupportInfo(), can(me, "services") ? openErrors() : 0, can(me, "deals") ? openReports() : 0]);
  const { counts, revenue, lists, shops, total, page, pages } = list;

  // Everything that needs the admin to do something, in one box at the top.
  const some = (l, tab) => ({ shops: l.first.map((s) => ({ ...s, href: `/app/admin/shops/${s.id}?tab=${tab}` })), more: l.count - l.first.length });
  const shopsWord = (l) => `${l.count} ${l.count === 1 ? "shop" : "shops"}`;
  const attention = [
    ...(can(me, "services") ? serviceAlerts : []).map((a) => ({ key: `svc-${a}`, text: a, href: "/app/admin/services", cta: "See Services" })),
    errors > 0 && { key: "errors", text: `${errors} ${errors === 1 ? "error" : "errors"} in the app not solved yet`, href: "/app/admin/errors", cta: "See Errors" },
    reports > 0 && { key: "reports", text: `${reports} ${reports === 1 ? "thing" : "things"} customers say ${reports === 1 ? "is" : "are"} wrong in the Nearby Deals app`, href: "/app/admin/deals/reports", cta: "See reports" },
    lists.due.count > 0 && { key: "due", text: `${shopsWord(lists.due)} with the trial ended or payment due`, href: "/app/admin?status=due", cta: "Show them", ...some(lists.due, "plan") },
    lists.spike.count > 0 && { key: "spike", text: `Google taps jumped on ${shopsWord(lists.spike)}`, ...some(lists.spike, "overview") },
    lists.burst.count > 0 && { key: "burst", text: `Unusual rating activity on ${shopsWord(lists.burst)}`, ...some(lists.burst, "overview") },
    lists.delete.count > 0 && { key: "delete", text: `${lists.delete.count} stopped ${lists.delete.count === 1 ? "shop is" : "shops are"} due for data deletion${lists.delete.late ? `, ${lists.delete.late} already past the ${DELETE_WITHIN_DAYS} days we promise` : ""}`, href: "/app/admin?status=closed", cta: "Show all", ...some(lists.delete, "danger") },
    lists.unpaid.count > 0 && { key: "unpaid", text: `${shopsWord(lists.unpaid)} on a fixed monthly price unpaid for over ${DELETE_REMINDER_DAYS} days. Closed? Pause it, then delete its data`, href: "/app/admin?status=closed", cta: "Show all", ...some(lists.unpaid, "plan") },
  ].filter(Boolean);

  const hrefFor = (n) => {
    const next = new URLSearchParams();
    if (q) next.set("q", sp.q);
    if (status !== "all") next.set("status", status);
    if (sort !== "new") next.set("sort", sort);
    if (pageSize !== 10) next.set("per", String(pageSize));
    if (n > 1) next.set("page", String(n));
    const qs = next.toString();
    return qs ? `/app/admin?${qs}` : "/app/admin";
  };

  return (
    <div className="space-y-5">
      {sp.deleted && (
        <p className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900 ring-1 ring-emerald-200" role="status">
          ✓ “{String(sp.deleted).slice(0, 100)}” and all its data were deleted.
        </p>
      )}
      <NeedsAttention items={attention} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Summary label="Paying shops" value={counts.paid} />
        <Summary label="On trial" value={counts.trial} />
        <Summary label="Trial ended / due" value={counts.due} accent={counts.due ? "text-red-600" : ""} />
        <Summary
          label="Monthly revenue"
          value={formatINR(revenue)}
          hint={`≈ ${formatINR(revenue / 30)}/day · goal ₹5,000/day · rating plans only (lari prices are in Deals → Billing)`}
        />
      </div>

      <div className="flex items-center">
        <h1 className="text-xl font-bold">Shops</h1>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {counts.all > 0 && can(me, "exports") && (
            <a href="/api/admin/shops/export" download className={btnSecondary} title="Every shop with status, plan end date, price, phone numbers and last 30 days of activity, as an Excel file">
              ⬇ Download list (Excel)
            </a>
          )}
          {can(me, "shops_edit") && (
            <Link href="/app/admin/shops/new" className={btnPrimary}>
              + Add shop
            </Link>
          )}
        </div>
      </div>

      {counts.all > 0 && <AdminShopFilters counts={counts} />}
      {status === "closed" && (
        <p className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-900 ring-1 ring-red-200" data-testid="closed-list">
          <b>Shops that stopped or have not paid for a long time.</b> We promise to delete a closed shop’s data within {DELETE_WITHIN_DAYS} days. Nothing is deleted by itself: open the shop, then “Danger zone”.{" "}
          <Link href="/app/admin" className="font-semibold underline">Show all shops</Link>
        </p>
      )}

      {counts.all === 0 ? (
        <p className={`${card} text-center text-muted`}>No shops yet. Add your first one.</p>
      ) : shops.length === 0 ? (
        <div className={`${card} text-center`}>
          <p className="font-medium">No shops match these filters</p>
          <Link href="/app/admin" className="mt-2 inline-block text-sm font-medium text-brand-700 underline">
            Clear filters
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {shops.map((s) => {
            const badges = [
              s.owner && !s.termsAgreed && ["terms not agreed", "bg-stone-200 text-stone-700"],
              !s.googlePlaceId && ["⚠ no Place ID", "bg-stone-200 text-stone-700"],
              s.spike && ["⚠ Google spike", "bg-amber-500 text-white", `${s.spike.count} Google taps ${s.spike.label} vs about ${s.spike.normal}/day`],
              s.bursts > 0 && ["⚠ unusual activity", "bg-amber-100 text-amber-900"],
              s.unpaidSince && [`₹ unpaid since ${fmtDate(s.unpaidSince)}`, "bg-amber-100 text-amber-900", "Its fixed monthly price has not been marked as paid since then. If the shop has closed, pause it and delete its data."],
              s.deleteBy && [new Date(s.deleteBy) < new Date() ? `🗑 delete now (was due ${fmtDate(s.deleteBy)})` : `🗑 delete by ${fmtDate(s.deleteBy)}`, new Date(s.deleteBy) < new Date() ? "bg-red-600 text-white" : "bg-red-100 text-red-800", "Stopped long ago. If the shop has left, download a copy if needed and delete it."],
              s.activity.unread > 0 && [`${s.activity.unread} unread`, "bg-red-600 text-white"],
            ].filter(Boolean);
            return (
              <li key={s.id} className={`${card} relative space-y-3 transition-shadow hover:ring-brand-500`}>
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {/* The whole card opens the shop (the link stretches over it). */}
                      <Link href={`/app/admin/shops/${s.id}`} className="font-semibold break-words after:absolute after:inset-0 after:rounded-2xl">
                        {s.name}
                      </Link>
                      <StatusBadge shop={s} />
                    </p>
                  </div>
                  <p className="shrink-0 text-right text-xs text-muted">
                    <span className="block text-sm font-semibold text-ink">{formatINR(s.totalPrice)}/mo</span>
                    {s.offersEnabled && <span className="block text-[11px]">incl. ⭐ Offers {formatINR(s.offersPrice)}</span>}
                    {s.addonLabels?.length > 0 && <span className="block text-[11px]">+ {s.addonLabels.join(", ")}</span>}
                    {s.status === "trial"
                      ? `Trial until ${fmtDate(s.trialEndsAt)}`
                      : s.status === "active"
                        ? s.paidUntil
                          ? `Paid until ${fmtDate(s.paidUntil)}`
                          : "Paid, no end date"
                        : "Paused"}
                  </p>
                </div>
                <p className="-mt-2 truncate text-sm text-muted">
                  /r/{s.slug} · {s.owner ? s.owner.email : "no owner login"}
                </p>

                {badges.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {badges.map(([text, cls, title]) => (
                      <span key={text} title={title} className={`rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${cls}`}>
                        {text}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-stone-100 pt-3">
                  <dl className="flex gap-5 text-sm">
                    <Metric label="Scans" value={s.activity.scans} />
                    <Metric label="Ratings" value={s.activity.ratings} />
                    <Metric label="→ Google" value={s.activity.googleClicks + (s.activity.directGoogle || 0)} />
                  </dl>
                  {s.contact.phone ? (
                    <div className="relative z-10 ml-auto flex min-w-0 items-center gap-3">
                      <span className="min-w-0 text-right text-xs leading-tight">
                        {s.contact.name && <span className="block truncate font-medium">{s.contact.name}</span>}
                        <span className="text-muted tabular-nums">{s.contact.phone}</span>
                      </span>
                      <a
                        href={telHref(s.contact.phone)}
                        aria-label={`Call ${s.contact.name || s.name}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        📞 Call
                      </a>
                    </div>
                  ) : (
                    <span className="ml-auto text-xs text-muted">No phone number</span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Pagination
        page={page}
        pages={pages}
        total={total}
        pageSize={pageSize}
        hrefFor={hrefFor}
        noun={total === 1 ? "shop" : "shops"}
      />
      <p className="text-xs text-muted">Scans, ratings and Google clicks are for the last 30 days.</p>

      {can(me, "settings") && (
      <details className={`${card} group`}>
        <summary className="cursor-pointer font-semibold">⚙️ Settings</summary>
        <div className="mt-3">
          <SupportPhoneRow phone={support.phone} changed={support.at ? `${fmtDate(support.at)}${support.by ? ` by ${support.by}` : ""}` : null} />
        </div>
      </details>
      )}
    </div>
  );
}

/** One box for everything that needs the admin's attention; nothing is shown when all is well. */
function NeedsAttention({ items }) {
  if (items.length === 0) return null;
  return (
    <section aria-label="Needs attention" data-testid="needs-attention" className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200">
      <h2 className="font-semibold">⚠ Needs your attention ({items.length})</h2>
      <ul className="mt-2 space-y-2">
        {items.map((a) => (
          <li key={a.key} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0">{a.text}</span>
            {a.shops?.map((sh) => (
              <Link key={sh.id} href={sh.href} className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-amber-900 ring-1 ring-amber-300 hover:ring-amber-500">
                {sh.name}
              </Link>
            ))}
            {a.more > 0 && <span className="text-xs">+{a.more} more</span>}
            {a.href && (
              <Link href={a.href} className="ml-auto font-semibold underline">
                {a.cta} →
              </Link>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Summary({ label, value, hint, accent = "" }) {
  return (
    <div className={card}>
      <p className="text-sm text-muted">{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${accent}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}

function Metric({ label, value }) {
  return (
    <div className="text-center">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="font-semibold tabular-nums">{fmtNum(value)}</dd>
    </div>
  );
}
