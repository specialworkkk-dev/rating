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
import { phoneDigits, telHref } from "@/lib/phone";
import { isShopActive } from "@/lib/shop";
import { adminShop } from "@/lib/shopInput";
import { getSpikesByShop } from "@/lib/spike";
import { DELETE_REMINDER_DAYS, DELETE_WITHIN_DAYS, inactiveSince } from "@/lib/deleteShop";
import { getServiceAlerts } from "@/lib/services";
import { getSupportInfo } from "@/lib/supportPhone";
import { getTermsVersion } from "@/lib/tokenSettings";
import { getActivityByShop, getBurstCountsByShop } from "@/lib/stats";
import Shop from "@/models/Shop";
import User from "@/models/User";

export const metadata = { title: "Admin · Review Booster" };

const PAGE_SIZES = [5, 10, 15, 25];

/** For shops stopped 75+ days ago: the date their data should be deleted by. */
function deleteReminder(shop) {
  const since = inactiveSince(shop);
  if (!since) return null;
  const days = (Date.now() - new Date(since)) / 864e5;
  return days >= DELETE_REMINDER_DAYS ? new Date(new Date(since).getTime() + DELETE_WITHIN_DAYS * 864e5).toISOString() : null;
}

/** Which billing bucket a shop is in right now. */
function category(s) {
  if (s.status === "paused") return "paused";
  if (!s.live) return "due";
  return s.status === "active" ? "paid" : "trial";
}

const SORTERS = {
  new: (a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""),
  name: (a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }),
  price: (a, b) => b.totalPrice - a.totalPrice,
  activity: (a, b) => b.activity.ratings - a.activity.ratings,
};

export default async function AdminHome({ searchParams }) {
  const me = await requirePagePerm("shops_view");

  const [docs, activity, bursts, spikes, serviceAlerts, termsVersion, support] = await Promise.all([
    Shop.find().sort({ createdAt: -1 }).lean(),
    getActivityByShop(30),
    getBurstCountsByShop(),
    getSpikesByShop(),
    getServiceAlerts(),
    getTermsVersion(),
    getSupportInfo(),
  ]);
  const owners = await User.find({ _id: { $in: docs.map((s) => s.ownerId).filter(Boolean) } })
    .select("name email")
    .lean();
  const ownerById = Object.fromEntries(owners.map((o) => [String(o._id), o]));
  const shops = docs.map((s) => ({
    ...adminShop(s, ownerById[String(s.ownerId)], termsVersion),
    live: isShopActive(s),
    activity: activity[String(s._id)] || { scans: 0, ratings: 0, googleClicks: 0, unread: 0 },
    bursts: bursts[String(s._id)] || 0,
    spike: spikes[String(s._id)] || null,
    deleteBy: deleteReminder(s),
  }));
  for (const s of shops) s.category = category(s);

  // Everything that needs the admin to do something, in one box at the top.
  const names = (list, tab) => list.slice(0, 6).map((s) => ({ id: s.id, name: s.name, href: `/app/admin/shops/${s.id}?tab=${tab}` }));
  const dueShops = shops.filter((s) => s.category === "due");
  const burstShops = shops.filter((s) => s.bursts > 0 && s.category !== "paused");
  const spikeShops = shops.filter((s) => s.spike);
  const deleteShops = shops.filter((s) => s.deleteBy);
  const attention = [
    ...(can(me, "services") ? serviceAlerts : []).map((a) => ({ key: `svc-${a}`, text: a, href: "/app/admin/services", cta: "See Services" })),
    dueShops.length > 0 && { key: "due", text: `${dueShops.length} ${dueShops.length === 1 ? "shop" : "shops"} with the trial ended or payment due`, href: "/app/admin?status=due", cta: "Show them", shops: names(dueShops, "plan"), more: dueShops.length - 6 },
    spikeShops.length > 0 && { key: "spike", text: `Google taps jumped on ${spikeShops.length} ${spikeShops.length === 1 ? "shop" : "shops"}`, shops: names(spikeShops, "overview"), more: spikeShops.length - 6 },
    burstShops.length > 0 && { key: "burst", text: `Unusual rating activity on ${burstShops.length} ${burstShops.length === 1 ? "shop" : "shops"}`, shops: names(burstShops, "overview"), more: burstShops.length - 6 },
    deleteShops.length > 0 && { key: "delete", text: `${deleteShops.length} stopped ${deleteShops.length === 1 ? "shop is" : "shops are"} due for data deletion`, shops: names(deleteShops, "danger"), more: deleteShops.length - 6 },
  ].filter(Boolean);

  const payingShops = shops.filter((s) => s.status === "active" && s.live);
  const paying = payingShops.length;
  const trials = shops.filter((s) => s.status === "trial" && s.live).length;
  const due = shops.filter((s) => s.status !== "paused" && !s.live).length;
  // Each shop pays its own agreed price.
  // Base price + Offers (premium) where it is switched on.
  const mrr = payingShops.reduce((sum, s) => sum + s.totalPrice, 0);

  // Filters, sort and pagination (all shops are small enough to do in memory).
  const sp = await searchParams;
  const q = String(sp.q || "").trim().toLowerCase();
  const status = ["paid", "trial", "due", "paused"].includes(sp.status) ? sp.status : "all";
  const sort = SORTERS[sp.sort] ? sp.sort : "new";
  const counts = { all: shops.length, paid: 0, trial: 0, due: 0, paused: 0 };
  for (const s of shops) counts[s.category] += 1;

  const filtered = shops
    .filter((s) => status === "all" || s.category === status)
    .filter(
      (s) =>
        !q ||
        [s.name, s.slug, s.owner?.email, s.owner?.name, s.contact.name].some((v) => v?.toLowerCase().includes(q)) ||
        (phoneDigits(q).length >= 4 && [s.contact.phone, s.contact.phone2].some((v) => phoneDigits(v).includes(phoneDigits(q))))
    )
    .sort(SORTERS[sort]);
  const pageSize = PAGE_SIZES.includes(Number(sp.per)) ? Number(sp.per) : 10;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const page = Math.min(Math.max(1, Number(sp.page) || 1), pages);
  const pageShops = filtered.slice((page - 1) * pageSize, page * pageSize);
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
        <Summary label="Paying shops" value={paying} />
        <Summary label="On trial" value={trials} />
        <Summary label="Trial ended / due" value={due} accent={due ? "text-red-600" : ""} />
        <Summary
          label="Monthly revenue"
          value={formatINR(mrr)}
          hint={`≈ ${formatINR(mrr / 30)}/day · goal ₹5,000/day`}
        />
      </div>

      <div className="flex items-center">
        <h1 className="text-xl font-bold">Shops</h1>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          {shops.length > 0 && can(me, "exports") && (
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

      {shops.length > 0 && <AdminShopFilters counts={counts} />}

      {shops.length === 0 ? (
        <p className={`${card} text-center text-muted`}>No shops yet. Add your first one.</p>
      ) : pageShops.length === 0 ? (
        <div className={`${card} text-center`}>
          <p className="font-medium">No shops match these filters</p>
          <Link href="/app/admin" className="mt-2 inline-block text-sm font-medium text-brand-700 underline">
            Clear filters
          </Link>
        </div>
      ) : (
        <ul className="space-y-3">
          {pageShops.map((s) => {
            const badges = [
              s.owner && !s.termsAgreed && ["terms not agreed", "bg-stone-200 text-stone-700"],
              !s.googlePlaceId && ["⚠ no Place ID", "bg-stone-200 text-stone-700"],
              s.spike && ["⚠ Google spike", "bg-amber-500 text-white", `${s.spike.count} Google taps ${s.spike.label} vs about ${s.spike.normal}/day`],
              s.bursts > 0 && ["⚠ unusual activity", "bg-amber-100 text-amber-900"],
              s.deleteBy && [`🗑 delete by ${fmtDate(s.deleteBy)}`, "bg-red-100 text-red-800", "Stopped long ago. If the shop has left, download a copy if needed and delete it."],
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
        total={filtered.length}
        pageSize={pageSize}
        hrefFor={hrefFor}
        noun={filtered.length === 1 ? "shop" : "shops"}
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
