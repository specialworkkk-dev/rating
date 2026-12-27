"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BOOST_TYPES, capKey, MAX_AREAS, MAX_DAYS, MAX_DURATIONS, priceKey, TYPE_NAMES } from "@/lib/boostCore";
import { btnPrimary, btnSecondary, card, smallInputClass } from "./ui";

const inr = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
const day = (d) => (d ? new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");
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
const STATE_WORD = { requested: "Asked", approved: "Approved, waiting for payment", scheduled: "Paid, starts soon", live: "Running now", ended: "Finished", rejected: "Rejected", cancelled: "Cancelled", lapsed: "Lapsed (never paid)" };
const FILTERS = [
  ["attention", "Needs action"],
  ["running", "Running"],
  ["paid", "Paid"],
  ["rejected", "Rejected"],
  ["cancelled", "Cancelled"],
  ["all", "All"],
];
const newId = () => `a${Math.random().toString(36).slice(2, 8)}`;

function Switch({ on, label, disabled, onClick, testid }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick} data-testid={testid} className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${on ? "bg-emerald-600" : "bg-stone-300"}`}>
      <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-6" : "translate-x-1"}`} />
    </button>
  );
}

async function call(url, method, body) {
  const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Couldn’t save");
  return json;
}

/** A length of time in days: typed freely, applied when the admin leaves the field (a number that isn't allowed goes back to what it was). */
function LengthInput({ value, commit, className, label }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return <input value={text} onChange={(e) => setText(e.target.value)} onBlur={() => commit(text) || setText(String(value))} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} inputMode="numeric" className={className} aria-label={label} />;
}

/** One booking: who, what, when, how much, and the buttons that move it along. */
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
      await call(`/api/admin/boost/${b.id}`, "PATCH", { action, ...extra });
      setOpen(null);
      onChanged();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }
  const price = b.price === 0 ? "Free" : inr(b.price);
  return (
    <article className={`${card} space-y-2`} data-testid="admin-boost-row" data-status={b.status} data-state={b.state}>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/app/admin/shops/${b.shopId}`} className="min-w-0 flex-1 truncate font-semibold underline-offset-2 hover:underline">{b.shopName || b.shopSlug}</Link>
        <span className={`rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${TONE[b.state] || TONE.ended}`}>{STATE_WORD[b.state] || b.state}</span>
      </div>
      <p className="text-sm text-stone-700">
        <b>{TYPE_NAMES[b.type]}</b> · {b.areaLabel} · {b.days} day{b.days === 1 ? "" : "s"} · {day(b.startsOn)} to {day(b.endsOn)}
      </p>
      <p className="text-sm">
        <b>{price}</b>
        {b.listPrice !== b.price && !b.usedFree && <span className="text-stone-500"> (list {inr(b.listPrice)}{b.discountPct ? `, ${b.discountPct}% off` : ""})</span>}
        {b.usedFree && <span className="text-emerald-800"> (used a free boost)</span>}
        <span className="text-xs text-stone-500"> · #{b.id.slice(-6).toUpperCase()}</span>
        {b.payRef && <span className="text-xs text-stone-500"> · ref {b.payRef}</span>}
      </p>
      {b.image && (
        <a href={b.image} target="_blank" rel="noopener noreferrer" className="block w-fit">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={b.image} alt="Banner picture" className="aspect-[2/1] w-64 rounded-lg object-cover ring-1 ring-stone-300" />
        </a>
      )}
      {b.note && <p className="rounded-lg bg-stone-50 px-3 py-2 text-sm">Owner’s note: {b.note}</p>}
      {b.adminNote && <p className="text-sm text-stone-600">Note: {b.adminNote}</p>}
      {["live", "ended", "scheduled"].includes(b.state) && <p className="text-sm text-stone-700">👀 seen {b.views} · 👆 tapped {b.clicks}</p>}

      {(b.status === "requested" || b.status === "approved") && (
        <div className="flex flex-wrap items-end gap-2 border-t border-stone-100 pt-2">
          <label className="text-xs font-medium">
            Change start day (optional)
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={`${smallInputClass} mt-0.5 !w-40`} />
          </label>
          {b.status === "requested" && (
            <button type="button" disabled={busy} onClick={() => act("approve", { startsOn: start || undefined })} className={btnPrimary} data-testid="boost-approve">
              {b.price === 0 ? "Approve & start (free)" : "Approve"}
            </button>
          )}
          {b.price > 0 && (
            <>
              <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Payment ref (optional)" maxLength={60} className={`${smallInputClass} !w-44`} aria-label="Payment reference" />
              <button type="button" disabled={busy} onClick={() => act("paid", { ref, startsOn: start || undefined })} className={b.status === "approved" ? btnPrimary : btnSecondary} data-testid="boost-paid">
                Mark paid & start
              </button>
            </>
          )}
          <button type="button" disabled={busy} onClick={() => setOpen(open === "reject" ? null : "reject")} className="rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800">
            Reject…
          </button>
        </div>
      )}
      {b.status === "paid" && b.state !== "ended" && (
        <div className="border-t border-stone-100 pt-2">
          <button type="button" disabled={busy} onClick={() => setOpen(open === "cancel" ? null : "cancel")} className="rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-medium text-red-800">
            Cancel this booking…
          </button>
        </div>
      )}
      {open && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 px-3 py-2" role="alertdialog">
          <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Reason the owner will see (optional)" maxLength={300} className={`${smallInputClass} min-w-48 flex-1`} aria-label="Reason" />
          <button type="button" disabled={busy} onClick={() => act(open, { note: why })} className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white" data-testid="boost-confirm-no">
            {open === "reject" ? "Yes, reject" : "Yes, cancel it"}
          </button>
          <button type="button" onClick={() => setOpen(null)} className={btnSecondary}>
            Keep it
          </button>
        </div>
      )}
    </article>
  );
}

/** The admin's Boost page: settings and prices, the bookings that need action, and which shops have Boost. */
export default function AdminBoost({ initial }) {
  const [cfg, setCfg] = useState(initial.cfg);
  const [paused, setPaused] = useState(initial.paused);
  const [summary, setSummary] = useState(initial.summary);
  const [boosts, setBoosts] = useState(initial.boosts);
  const [filter, setFilter] = useState("attention");
  const [shops, setShops] = useState(initial.shops);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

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

  // ---- settings ----
  const setCfgField = (k, v) => setCfg((c) => ({ ...c, [k]: v }));
  const setArea = (i, patch) => setCfg((c) => ({ ...c, areas: c.areas.map((a, j) => (j === i ? { ...a, ...patch } : a)) }));
  const addArea = () => cfg.areas.length < MAX_AREAS && setCfg((c) => ({ ...c, areas: [...c.areas, { id: newId(), label: "", km: "" }] }));
  const removeArea = (i) => setCfg((c) => ({ ...c, areas: c.areas.filter((_, j) => j !== i) }));
  // A length is applied when the admin leaves the field (so the digits passing through while typing can't be mistaken for another column). Its prices move with it.
  function commitDuration(i, raw) {
    const v = String(raw).trim();
    const next = Number(v);
    if (!/^\d{1,3}$/.test(v) || next < 1 || next > MAX_DAYS || cfg.durations.some((d, j) => j !== i && Number(d) === next)) return false;
    setCfg((c) => {
      const old = Number(c.durations[i]);
      const prices = { ...c.prices };
      if (old !== next && !c.durations.some((d, j) => j !== i && Number(d) === old)) {
        for (const k of Object.keys(prices)) if (k.endsWith(`|${old}`)) { prices[`${k.slice(0, -String(old).length)}${next}`] = prices[k]; delete prices[k]; }
      }
      return { ...c, durations: c.durations.map((d, j) => (j === i ? next : d)), prices };
    });
    return true;
  }
  const addDuration = () => cfg.durations.length < MAX_DURATIONS && setCfg((c) => ({ ...c, durations: [...c.durations, ""] }));
  const removeDuration = (i) => setCfg((c) => ({ ...c, durations: c.durations.filter((_, j) => j !== i) }));
  const setPrice = (k, v) => setCfg((c) => ({ ...c, prices: { ...c.prices, [k]: v } }));
  const setCap = (k, v) => setCfg((c) => ({ ...c, caps: { ...c.caps, [k]: v } }));
  const setPay = (k, v) => setCfg((c) => ({ ...c, pay: { ...c.pay, [k]: v } }));

  async function saveCfg() {
    setBusy(true);
    setMsg(null);
    try {
      const j = await call("/api/admin/boost", "PUT", { cfg });
      setCfg(j.cfg);
      setMsg({ ok: true, text: "Saved. Owners see the new offers straight away." });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }
  async function togglePause() {
    setBusy(true);
    setMsg(null);
    try {
      const j = await call("/api/admin/boost", "PUT", { paused: !paused });
      setPaused(j.paused);
      setMsg({ ok: true, text: j.paused ? "Paused. Nobody can send a new request. Bookings already paid keep running." : "Boost is open for new requests again." });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  // ---- shops ----
  async function saveShop(s, patch) {
    setMsg(null);
    try {
      const j = await call(`/api/admin/shops/${s.id}/boost`, "PATCH", patch);
      setShops((list) => list.map((x) => (x.id === s.id ? { ...x, boostOn: j.on, discountPct: j.discountPct, free: j.free } : x)));
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    }
  }
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = t ? shops.filter((s) => `${s.name} ${s.slug} ${s.area}`.toLowerCase().includes(t)) : shops;
    return [...list].sort((a, b) => Number(b.boostOn) - Number(a.boostOn) || a.name.localeCompare(b.name)).slice(0, 80);
  }, [shops, q]);
  const onCount = shops.filter((s) => s.boostOn).length;

  const durations = cfg.durations;
  return (
    <div className="space-y-6" data-testid="admin-boost">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Waiting for you", summary.requested + summary.approved, summary.requested ? `${summary.requested} to check` : summary.approved ? `${summary.approved} to be paid` : "nothing waiting"],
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

      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`sticky top-16 z-10 rounded-xl px-3 py-2 text-sm shadow-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`} data-testid="boost-admin-msg">
          {msg.text}
        </p>
      )}

      {/* Bookings */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold">Bookings</h2>
          <div className="ml-auto flex flex-wrap gap-1 rounded-xl bg-stone-200/60 p-1 text-sm">
            {FILTERS.map(([k, label]) => (
              <button key={k} type="button" onClick={() => pick(k)} aria-pressed={filter === k} className={`rounded-lg px-3 py-1.5 whitespace-nowrap ${filter === k ? "bg-white font-medium shadow-sm" : "text-stone-600"}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
        {!boosts.length && <p className={`${card} text-sm text-muted`}>Nothing here.</p>}
        {boosts.map((b) => (
          <BoostRow key={b.id} b={b} onChanged={() => reload()} setMsg={setMsg} />
        ))}
      </section>

      {/* Settings */}
      <section className={`${card} space-y-5`} data-testid="boost-settings">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Boost settings</h2>
            <p className="mt-1 text-xs text-muted">Everything owners can buy comes from here. A choice with no price is not offered. Pausing stops new requests; bookings already paid keep running.</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium">{paused ? "Paused" : "Open"}</span>
            <Switch on={!paused} label="Boost open for new requests" disabled={busy} onClick={togglePause} testid="boost-pause" />
          </div>
        </div>

        <div>
          <p className="text-sm font-medium">What can be bought</p>
          <div className="mt-1 flex flex-wrap gap-4">
            {BOOST_TYPES.map((t) => (
              <label key={t} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={cfg.types[t]} onChange={(e) => setCfg((c) => ({ ...c, types: { ...c.types, [t]: e.target.checked } }))} className="size-4" />
                {TYPE_NAMES[t]} <span className="text-xs text-muted">{t === "featured" ? "(first in the list, “Sponsored”)" : "(their picture on the home banner)"}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Areas <span className="text-xs font-normal text-muted">(radius around the shop; empty = the whole app)</span></p>
          {cfg.areas.map((a, i) => (
            <div key={a.id} className="flex flex-wrap items-center gap-2">
              <input value={a.label} onChange={(e) => setArea(i, { label: e.target.value })} maxLength={40} placeholder="Name owners see" className={`${smallInputClass} min-w-44 flex-1`} aria-label={`Area ${i + 1} name`} />
              <input value={a.km ?? ""} onChange={(e) => setArea(i, { km: e.target.value })} inputMode="decimal" placeholder="km" className={`${smallInputClass} !w-20`} aria-label={`Area ${i + 1} radius in km`} />
              <span className="text-xs text-muted">km</span>
              {cfg.areas.length > 1 && (
                <button type="button" onClick={() => removeArea(i)} className="text-sm text-red-700 underline" aria-label={`Remove area ${i + 1}`}>Remove</button>
              )}
            </div>
          ))}
          {cfg.areas.length < MAX_AREAS && <button type="button" onClick={addArea} className={btnSecondary}>+ Add an area</button>}
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Lengths of time <span className="text-xs font-normal text-muted">(days)</span></p>
          <div className="flex flex-wrap items-center gap-2">
            {durations.map((d, i) => (
              <span key={i} className="inline-flex items-center gap-1 rounded-lg bg-stone-100 px-2 py-1">
                <LengthInput value={d} commit={(v) => commitDuration(i, v)} className={`${smallInputClass} !w-16`} label={`Length ${i + 1} in days`} />
                <span className="text-xs">days</span>
                {durations.length > 1 && <button type="button" onClick={() => removeDuration(i)} className="px-1 text-red-700" aria-label={`Remove length ${i + 1}`}>×</button>}
              </span>
            ))}
            {durations.length < MAX_DURATIONS && <button type="button" onClick={addDuration} className={btnSecondary}>+ Add</button>}
          </div>
        </div>

        {BOOST_TYPES.map((t) => (
          <div key={t} className="space-y-2">
            <p className="text-sm font-medium">{TYPE_NAMES[t]}: prices in rupees <span className="text-xs font-normal text-muted">(empty = not offered, 0 = free)</span></p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[32rem] text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="py-1 pr-2 font-medium">Area</th>
                    {durations.map((d, i) => (
                      <th key={i} className="px-1 py-1 font-medium">{d || "?"} d</th>
                    ))}
                    <th className="px-1 py-1 font-medium" title="At most this many can run together where their areas overlap. Empty = no limit.">Max together</th>
                  </tr>
                </thead>
                <tbody>
                  {cfg.areas.map((a) => (
                    <tr key={a.id}>
                      <td className="py-1 pr-2">{a.label || "(no name)"}</td>
                      {durations.map((d, i) => (
                        <td key={i} className="px-1 py-1">
                          <input value={cfg.prices[priceKey(t, a.id, Number(d))] ?? ""} onChange={(e) => setPrice(priceKey(t, a.id, Number(d)), e.target.value)} inputMode="numeric" className={`${smallInputClass} !w-20`} aria-label={`${TYPE_NAMES[t]} price, ${a.label}, ${d} days`} data-testid={`price-${t}-${a.id}-${d}`} />
                        </td>
                      ))}
                      <td className="px-1 py-1">
                        <input value={cfg.caps[capKey(t, a.id)] ?? ""} onChange={(e) => setCap(capKey(t, a.id), e.target.value)} inputMode="numeric" className={`${smallInputClass} !w-16`} aria-label={`${TYPE_NAMES[t]} most running together, ${a.label}`} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" checked={cfg.approval} onChange={(e) => setCfgField("approval", e.target.checked)} className="mt-0.5 size-4" />
            <span>
              <span className="font-medium">I check every request first</span>
              <span className="block text-xs text-muted">On: the owner is told how to pay only after you approve (and you see the banner picture first). Off: they are told straight away.</span>
            </span>
          </label>
          <label className="block text-sm font-medium">
            Owners can book up to this many days ahead
            <input value={cfg.maxAheadDays} onChange={(e) => setCfgField("maxAheadDays", e.target.value)} inputMode="numeric" className={`${smallInputClass} mt-1 !w-24`} />
          </label>
        </div>

        <div className="space-y-3">
          <p className="text-sm font-medium">How owners pay</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              UPI ID
              <input value={cfg.pay.upi} onChange={(e) => setPay("upi", e.target.value)} maxLength={60} placeholder="name@bank" className={`${smallInputClass} mt-1`} />
            </label>
            <label className="block text-sm">
              Name on the account
              <input value={cfg.pay.name} onChange={(e) => setPay("name", e.target.value)} maxLength={60} className={`${smallInputClass} mt-1`} />
            </label>
            <label className="block text-sm">
              Phone / WhatsApp to tell after paying
              <input value={cfg.phone} onChange={(e) => setCfgField("phone", e.target.value)} maxLength={30} className={`${smallInputClass} mt-1`} />
            </label>
            <label className="block text-sm">
              A line of payment help (optional)
              <input value={cfg.pay.note} onChange={(e) => setPay("note", e.target.value)} maxLength={300} className={`${smallInputClass} mt-1`} />
            </label>
          </div>
          <label className="block text-sm">
            Terms owners can read (optional)
            <textarea value={cfg.terms} onChange={(e) => setCfgField("terms", e.target.value)} rows={4} maxLength={1500} className={`${smallInputClass} mt-1`} />
          </label>
        </div>

        <button type="button" onClick={saveCfg} disabled={busy} className={btnPrimary} data-testid="boost-save">
          Save settings
        </button>
      </section>

      {/* Shops */}
      <section className={`${card} space-y-3`} data-testid="boost-shops">
        <div className="flex flex-wrap items-center gap-2">
          <div>
            <h2 className="text-lg font-semibold">Which shops have Boost</h2>
            <p className="text-xs text-muted">Only shops you switch on see the Boost page. Off by default. {onCount} on.</p>
          </div>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a shop" className={`${smallInputClass} ml-auto !w-48`} aria-label="Search shops" />
        </div>
        <div className="divide-y divide-stone-100">
          {shown.map((s) => (
            <div key={s.id} className="flex flex-wrap items-center gap-3 py-2" data-testid="boost-shop-row">
              <Switch on={s.boostOn} label={`Boost for ${s.name}`} onClick={() => saveShop(s, { on: !s.boostOn })} testid={`boost-shop-${s.slug}`} />
              <Link href={`/app/admin/shops/${s.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">
                {s.name} <span className="text-xs font-normal text-muted">{s.area}</span>
              </Link>
              {s.boostOn && (
                <>
                  <label className="text-xs">
                    Discount %
                    <input defaultValue={s.discountPct || ""} onBlur={(e) => e.target.value !== String(s.discountPct || "") && saveShop(s, { discountPct: e.target.value })} inputMode="numeric" className={`${smallInputClass} ml-1 !w-16`} />
                  </label>
                  <label className="text-xs">
                    Free boosts
                    <input defaultValue={s.free || ""} onBlur={(e) => e.target.value !== String(s.free || "") && saveShop(s, { free: e.target.value })} inputMode="numeric" className={`${smallInputClass} ml-1 !w-16`} />
                  </label>
                </>
              )}
            </div>
          ))}
          {!shown.length && <p className="py-3 text-sm text-muted">No shop found. Only shops with Nearby Deals switched on are listed.</p>}
        </div>
      </section>
    </div>
  );
}
