"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import AdminBoostSetup from "@/components/AdminBoostSetup";
import AdminBoostShops from "@/components/AdminBoostShops";
import { call, day, inr, Note, Num, Switch } from "@/components/AdminBoostBits";
import { TYPE_NAMES } from "@/lib/boostCore";
import { btnPrimary, btnSecondary, card, smallInputClass } from "./ui";

const TONE = {
  requested: "bg-amber-50 text-amber-900 ring-amber-200",
  approved: "bg-sky-50 text-sky-900 ring-sky-200",
  scheduled: "bg-violet-50 text-violet-900 ring-violet-200",
  live: "bg-emerald-50 text-emerald-900 ring-emerald-200",
  ended: "bg-stone-100 text-stone-700 ring-stone-200",
  rejected: "bg-red-50 text-red-800 ring-red-200",
  cancelled: "bg-stone-100 text-stone-700 ring-stone-200",
  lapsed: "bg-stone-100 text-stone-700 ring-stone-200",
};
const STATE_WORD = { requested: "Asked", approved: "Waiting for payment", scheduled: "Paid, starts soon", live: "Running now", ended: "Finished", rejected: "Rejected", cancelled: "Cancelled", lapsed: "Lapsed (never paid)" };
const FILTERS = [
  ["attention", "To do"],
  ["running", "Running"],
  ["paid", "Paid"],
  ["all", "All"],
];
const TRACK = ["Asked", "Approved", "Paid", "Running"];

/** Where a booking is on its way. */
function Track({ state }) {
  const at = { requested: 1, approved: 2, scheduled: 3, live: 4, ended: 4 }[state];
  if (!at) return null;
  return (
    <ol className="flex items-center gap-1" aria-label={TRACK[at - 1]}>
      {TRACK.map((label, i) => (
        <li key={label} className="flex flex-1 flex-col items-center gap-1 text-center">
          <span className={`h-1.5 w-full rounded-full ${i + 1 <= at ? (state === "ended" ? "bg-stone-400" : "bg-emerald-500") : "bg-stone-200"}`} />
          <span className={`text-[11px] leading-tight ${i + 1 === at && state !== "ended" ? "font-bold text-stone-900" : "text-stone-500"}`}>{label}</span>
        </li>
      ))}
    </ol>
  );
}

/** One booking: who, what, when, how much, and the one thing to do next. */
function BoostRow({ b, onChanged, setMsg }) {
  const [busy, setBusy] = useState(false);
  const [ref, setRef] = useState("");
  const [start, setStart] = useState("");
  const [why, setWhy] = useState("");
  const [open, setOpen] = useState(null); // "reject" | "cancel"
  async function act(action, extra = {}) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await call(`/api/admin/boost/${b.id}`, "PATCH", { action, ...extra });
      setOpen(null);
      if (r.refundDue != null) setMsg({ ok: true, text: r.refundDue > 0 ? `Removed. Give back ${inr(r.refundDue)} to ${b.shopName || b.shopSlug}.` : "Removed. Nothing to give back." });
      onChanged();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }
  const free = b.price === 0;
  const price = free ? "Free" : inr(b.price);
  const waiting = b.status === "requested" || b.status === "approved";
  return (
    <article className={`${card} space-y-3 ${waiting ? "ring-2 ring-sky-200" : ""}`} data-testid="admin-boost-row" data-status={b.status} data-state={b.state}>
      <div className="flex flex-wrap items-center gap-2">
        {b.gone ? (
          <span className="min-w-0 flex-1 truncate text-base font-bold text-stone-500">{b.shopName}</span>
        ) : (
          <Link href={`/app/admin/shops/${b.shopId}`} className="min-w-0 flex-1 truncate text-base font-bold underline-offset-2 hover:underline">{b.shopName || b.shopSlug}</Link>
        )}
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${b.notShown ? TONE.requested : TONE[b.state] || TONE.ended}`}>{b.notShown ? (b.notShown === "off" ? "Not shown: banners off" : "Paused") : STATE_WORD[b.state] || b.state}</span>
      </div>
      <p className="text-sm text-stone-700">
        {b.type === "featured" ? "⭐" : "🖼"} <b>{TYPE_NAMES[b.type]}</b> · {b.areaLabel} · {b.days} day{b.days === 1 ? "" : "s"} · {day(b.startsOn)} to {day(b.endsOn)}
      </p>
      <p className="text-sm">
        <b className="text-base">{price}</b>
        {b.listPrice !== b.price && !b.usedFree && <span className="text-stone-500"> (list {inr(b.listPrice)}{b.discountPct ? `, ${b.discountPct}% off` : ""})</span>}
        {b.usedFree && <span className="text-emerald-800"> (used a free boost)</span>}
        <span className="text-xs text-stone-500"> · #{b.id.slice(-6).toUpperCase()}</span>
        {b.payRef && <span className="text-xs text-stone-500"> · ref {b.payRef}</span>}
      </p>
      <Track state={b.state} />
      {b.notShown && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-200" data-testid="admin-boost-notshown">⏸ {b.notShown === "off" ? "All banners are switched off" : "You paused this banner on the Ads page"}, so customers don’t see it. The days it is off are added to the money back. <Link href="/app/admin/deals/ads" className="underline">Open Ads</Link></p>
      )}
      {b.noProducts && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-200" data-testid="admin-boost-noproducts">⚠ This shop has no product on show right now, so there is nothing to show in the app yet. {b.status === "paid" ? "It will show as soon as the shop adds one." : "Ask the shop to add a product before you take the money."}</p>}
      {!b.noProducts && b.coversTill && b.coversTill < b.endsOn && ["scheduled", "live"].includes(b.state) && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-200" data-testid="admin-boost-short">⚠ This shop’s products end on {day(b.coversTill)}, but this boost runs till {day(b.endsOn)}. After that it has nothing to show. Ask the shop to press “Keep them” on their Boost page.</p>
      )}
      {["requested", "approved", "scheduled", "live"].includes(b.state) && (b.shopOff || (b.planEnds && b.planEnds < b.endsOn)) && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-200" data-testid="admin-boost-plan">⚠ {b.shopOff ? "This shop is paused or its plan has ended, so it is not shown." : `This shop’s plan ends on ${day(b.planEnds)}, before this boost ends on ${day(b.endsOn)}. After that it is not shown.`} Renew the plan first.{b.shopOff && waiting ? " It can’t be started before that." : ""}</p>
      )}
      {b.refund?.lost > 0 && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900 ring-1 ring-amber-200" data-testid="admin-boost-lost">⚠ Customers could not see it on {b.refund.lost} of its {b.refund.days} paid day{b.refund.days === 1 ? "" : "s"} (shop off or banner paused).{b.refund.price > 0 && ` Those days are worth ${inr(b.refund.lostAmount)}.${b.state === "ended" ? " Give it back yourself if you agree; the app moves no money." : ""}`}</p>
      )}
      {waiting && <p className="text-xs text-stone-600">When it starts, the shop’s products are kept running till {day(b.endsOn)}, and the shop can’t remove its last one.</p>}
      {b.status === "cancelled" && b.refundDue != null && (
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900 ring-1 ring-emerald-200" data-testid="boost-refund-due">Removed after {b.usedDays} of {b.days} day{b.days === 1 ? "" : "s"}. To give back: {inr(b.refundDue)} (send it yourself; the app moves no money).</p>
      )}
      {b.image && (
        <a href={b.image} target="_blank" rel="noopener noreferrer" className="block w-fit">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={b.image} alt="Banner picture" className="aspect-[2/1] w-64 rounded-lg object-cover ring-1 ring-stone-300" />
        </a>
      )}
      {b.note && <p className="rounded-lg bg-stone-50 px-3 py-2 text-sm">Shop’s note: {b.note}</p>}
      {b.adminNote && <p className="text-sm text-stone-600">Note: {b.adminNote}</p>}
      {["live", "ended", "scheduled"].includes(b.state) && <p className="text-sm text-stone-700">👀 seen by {b.views} · 👆 tapped {b.clicks}</p>}

      {b.status === "requested" && (
        <div className="space-y-2 rounded-2xl bg-sky-50 px-4 py-3 ring-1 ring-sky-200">
          <p className="text-sm font-bold text-sky-950">Step 1 · Check this request</p>
          <p className="text-sm text-stone-700">{free ? "It is free, so it starts as soon as you approve." : "If it looks fine, approve it. The shop is then shown how to pay you."}{b.type === "banner" ? " Look at the picture first." : ""}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => act("approve", { startsOn: start || undefined })} className={btnPrimary} data-testid="boost-approve">
              {free ? "Approve and start" : "Approve"}
            </button>
            <button type="button" disabled={busy} onClick={() => setOpen(open === "reject" ? null : "reject")} className="rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800">
              Reject…
            </button>
          </div>
        </div>
      )}
      {b.status === "approved" && (
        <div className="space-y-2 rounded-2xl bg-sky-50 px-4 py-3 ring-1 ring-sky-200">
          <p className="text-sm font-bold text-sky-950">Step 2 · Waiting for {price} from the shop</p>
          <p className="text-sm text-stone-700">When the money has reached your account, press the green button. The boost then starts by itself.</p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs font-medium">
              Payment reference (optional)
              <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="UTR / note" maxLength={60} className={`${smallInputClass} mt-0.5 !w-44`} />
            </label>
            <button type="button" disabled={busy} onClick={() => act("paid", { ref, startsOn: start || undefined })} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" data-testid="boost-paid">
              ✓ Money received · Start it
            </button>
            <button type="button" disabled={busy} onClick={() => setOpen(open === "reject" ? null : "reject")} className="rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800">
              Reject…
            </button>
          </div>
        </div>
      )}
      {waiting && (
        <details className="text-sm">
          <summary className="cursor-pointer text-stone-600">More options</summary>
          <label className="mt-2 block text-xs font-medium">
            Start on a different day (optional)
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={`${smallInputClass} mt-0.5 !w-44`} />
          </label>
        </details>
      )}
      {b.status === "paid" && b.state !== "ended" && (
        <button type="button" disabled={busy} onClick={() => setOpen(open === "cancel" ? null : "cancel")} className="text-sm font-medium text-red-700 underline">
          Remove from boost…
        </button>
      )}
      {open === "cancel" && b.refund && (
        <div className="space-y-1 rounded-xl bg-emerald-50 px-3 py-2 text-emerald-950 ring-1 ring-emerald-200" data-testid="boost-refund">
          {b.refund.price > 0 ? (
            <>
              <p className="text-sm">Paid {inr(b.refund.price)} for {b.refund.days} day{b.refund.days === 1 ? "" : "s"} · used {b.refund.used} (today counts) · left {b.refund.left}{b.refund.lost > 0 ? ` (with ${b.refund.lost} not shown)` : ""}</p>
              <p className="text-xl font-extrabold">Give back {inr(b.refund.amount)}</p>
              <p className="text-xs">{inr(b.refund.price)} × {b.refund.left} ÷ {b.refund.days}. The app moves no money: send it to the shop yourself.</p>
            </>
          ) : (
            <p className="text-sm font-semibold">This boost was free: nothing to give back.</p>
          )}
        </div>
      )}
      {open && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 px-3 py-2" role="alertdialog">
          <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Reason the shop will see (optional)" maxLength={300} className={`${smallInputClass} min-w-48 flex-1`} aria-label="Reason" />
          <button type="button" disabled={busy} onClick={() => act(open, { note: why })} className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white" data-testid="boost-confirm-no">
            {open === "reject" ? "Yes, reject" : "Yes, remove it"}
          </button>
          <button type="button" onClick={() => setOpen(null)} className={btnSecondary}>
            Keep it
          </button>
        </div>
      )}
    </article>
  );
}

/** The admin's Boost page in three steps: set it up, choose the shops, then handle the requests. */
export default function AdminBoost({ initial }) {
  const [saved, setSaved] = useState(initial.cfg); // the settings as the shops see them
  const [paused, setPaused] = useState(initial.paused);
  const [summary, setSummary] = useState(initial.summary);
  const [boosts, setBoosts] = useState(initial.boosts);
  const [filter, setFilter] = useState("attention");
  const [changed, setChanged] = useState({}); // shops changed on this page, by id
  const [onNow, setOnNow] = useState(null); // how many shops have Boost on, as the server said after the last change
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  const hasPrice = Object.values(saved.prices || {}).some((v) => v !== "" && v != null);
  const hasPay = Boolean(saved.pay?.upi?.trim());
  const ready = hasPrice && hasPay;
  const onCount = onNow ?? initial.onCount;
  const waiting = summary.requested + summary.approved;
  const [tab, setTab] = useState(() => (!ready ? "setup" : onCount === 0 ? "shops" : "requests"));

  const reload = useCallback(
    async (f = filter) => {
      try {
        const j = await call(`/api/admin/boost?filter=${f}`, "GET");
        setBoosts(j.boosts);
        setSummary(j.summary);
      } catch (e) {
        setMsg({ ok: false, text: e.message });
      }
    },
    [filter]
  );
  const pick = (f) => {
    setFilter(f);
    reload(f);
  };

  async function togglePause() {
    setBusy(true);
    setMsg(null);
    try {
      const j = await call("/api/admin/boost", "PUT", { paused: !paused });
      setPaused(j.paused);
      setMsg({ ok: true, text: j.paused ? "Paused. Nobody can send a new request. Bookings already paid keep running." : "Open again. Shops can send new requests." });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  const tabs = useMemo(
    () => [
      { id: "setup", n: 1, title: "Set up", sub: ready ? "Ready" : !hasPrice ? "Add prices" : "Add your UPI ID", done: ready },
      { id: "shops", n: 2, title: "Shops", sub: onCount ? `${onCount} switched on` : "None switched on", done: onCount > 0 },
      { id: "requests", n: 3, title: "Requests", sub: waiting ? `${waiting} waiting` : "Nothing waiting", done: false, alert: waiting > 0 },
    ],
    [ready, hasPrice, onCount, waiting]
  );

  return (
    <div className="space-y-5" data-testid="admin-boost">
      <section className={`${card} space-y-3`}>
        <p className="text-sm text-stone-700">Shops can pay to be <b>shown first</b> in the Nearby Deals list, or to put <b>their own picture</b> on the home banner. Do these three things, in this order:</p>
        <div className="grid gap-2 sm:grid-cols-3" role="tablist">
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} data-testid={`boost-tab-${t.id}`} className={`flex items-center gap-3 rounded-2xl px-3 py-3 text-left ring-2 transition ${tab === t.id ? "bg-sky-50 ring-sky-600" : "bg-white ring-stone-200 hover:ring-stone-400"}`}>
              <Num n={t.n} done={t.done} on={tab === t.id} />
              <span className="min-w-0">
                <span className="block text-base font-bold">{t.title}</span>
                <span className={`block text-xs ${t.alert ? "font-bold text-amber-800" : "text-stone-600"}`}>{t.sub}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 px-3 py-2 ring-1 ring-stone-200">
          <p className="text-sm">
            <b>{paused ? "Paused" : "Open"}</b> <span className="text-stone-600">{paused ? "· shops can’t send new requests now" : "· shops can send new requests"}</span>
          </p>
          <Switch on={!paused} label="Boost open for new requests" disabled={busy} onClick={togglePause} testid="boost-pause" />
        </div>
        <Note msg={msg} testid="boost-admin-msg" />
      </section>

      {summary.bannersOff && (
        <section className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-950 ring-1 ring-amber-300" data-testid="admin-boost-bannersoff" role="status">
          <b>⚠ All banners are switched off.</b>{" "}
          {summary.bannersOff.paid > 0 && `${summary.bannersOff.paid} paid shop banner${summary.bannersOff.paid === 1 ? " is" : "s are"} not being shown. `}
          {summary.bannersOff.waiting > 0 && `${summary.bannersOff.waiting} banner request${summary.bannersOff.waiting === 1 ? "" : "s"} can’t be approved or started. `}
          <Link href="/app/admin/deals/ads" className="font-semibold underline">Switch them on in Ads</Link>.
        </section>
      )}

      {summary.empty?.length > 0 && (
        <section className="space-y-2 rounded-2xl bg-amber-50 px-4 py-3 text-amber-950 ring-1 ring-amber-300" data-testid="admin-boost-empty" role="status">
          <h2 className="text-sm font-bold">⚠ {summary.empty.length} paid boost{summary.empty.length === 1 ? "" : "s"} with nothing to show tomorrow</h2>
          <ul className="space-y-1 text-sm">
            {summary.empty.map((e) => (
              <li key={e.id}>
                <Link href={`/app/admin/shops/${e.shopId}`} className="font-semibold underline">{e.shopName}</Link> · {TYPE_NAMES[e.type]} till {day(e.endsOn)} ·{" "}
                {e.till ? "its last product ends tonight" : e.running ? "no product running now" : "no product running"}
              </li>
            ))}
          </ul>
          <p className="text-xs">Call the shop and ask them to open their products page or Boost page.</p>
        </section>
      )}

      {tab === "setup" && <AdminBoostSetup saved={saved} onSaved={setSaved} />}
      {tab === "shops" && <AdminBoostShops first={initial.shops} changed={changed} setChanged={setChanged} onCount={onCount} setOnCount={setOnNow} />}

      {tab === "requests" && (
        <div className="space-y-4" data-testid="boost-requests">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Waiting for you", waiting, summary.requested ? `${summary.requested} to check` : summary.approved ? `${summary.approved} to be paid` : "nothing waiting"],
              ["Running now", summary.running, "paid and live"],
              ["Paid this month", inr(summary.paidThisMonth), `${summary.paidCountThisMonth} booking${summary.paidCountThisMonth === 1 ? "" : "s"}`],
              ["Paid in total", inr(summary.paidTotal), `${summary.paidCountTotal} booking${summary.paidCountTotal === 1 ? "" : "s"}`],
            ].map(([label, value, sub]) => (
              <div key={label} className={`${card} !p-4`}>
                <p className="text-xs font-medium text-muted">{label}</p>
                <p className="text-2xl font-extrabold tabular-nums">{value}</p>
                <p className="text-xs text-stone-500">{sub}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-1 rounded-xl bg-stone-200/60 p-1 text-sm">
            {FILTERS.map(([k, label]) => (
              <button key={k} type="button" onClick={() => pick(k)} aria-pressed={filter === k} className={`flex-1 rounded-lg px-3 py-2 whitespace-nowrap ${filter === k ? "bg-white font-semibold shadow-sm" : "text-stone-600"}`}>
                {label}
              </button>
            ))}
          </div>
          {!boosts.length && <p className={`${card} text-sm text-muted`}>{filter === "attention" ? "Nothing to do right now. 🎉" : "Nothing here."}</p>}
          {boosts.map((b) => (
            <BoostRow key={b.id} b={b} onChanged={() => reload()} setMsg={setMsg} />
          ))}
        </div>
      )}
    </div>
  );
}
