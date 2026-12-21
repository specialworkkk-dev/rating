"use client";

import { Fragment, useMemo, useState } from "react";
import { btnSecondary, card, smallInputClass } from "@/components/ui";

const RANGES = [
  { key: "7", label: "7 days" },
  { key: "30", label: "30 days" },
  { key: "all", label: "All time" },
];
const SORTS = {
  taps: (r, k) => total(r.taps[k]),
  name: null,
  products: (r) => r.deals.length,
};
const total = (t) => t.open + t.directions + t.call;
const inr = (n) => (n == null ? "" : `₹${Number(n).toLocaleString("en-IN")}`);

function LimitCell({ row, onSaved }) {
  const [v, setV] = useState(String(row.limit));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const changed = v !== String(row.limit);
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/deals/shops/${row.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dealsLimit: v }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      onSaved(json.dealsLimit);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="flex items-center gap-1">
        <input type="number" min="0" max="50" value={v} onChange={(e) => setV(e.target.value)} className={`${smallInputClass} !w-16`} aria-label={`Product limit for ${row.name}`} />
        {changed && (
          <button type="button" onClick={save} disabled={busy} className="rounded-lg bg-ink px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
            {busy ? "…" : "Save"}
          </button>
        )}
      </div>
      {err && <p role="alert" className="mt-1 text-xs text-red-700">{err}</p>}
    </div>
  );
}

const fmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** The "products only" password link for a shop that has no owner login (for example one that isn't on Google). */
function AccessPanel({ row, onChange }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [copied, setCopied] = useState(false);
  const link = `${typeof window === "undefined" ? "" : window.location.origin}/deals/${row.slug}`;
  const a = row.access;

  async function send(body, okText) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/deals/shops/${row.id}/access`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      onChange(json.access);
      setPw("");
      setMsg({ ok: true, text: okText });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  return (
    <div className="space-y-3 text-sm">
      <p>
        <b>Products-only link</b>: {a.on ? <span className="font-semibold text-emerald-700">ON</span> : <span className="font-semibold text-stone-500">OFF</span>}
        {a.setAt ? <span className="text-muted"> · password set {fmt.format(new Date(a.setAt))}</span> : null}
      </p>
      <p className="text-muted">For a shop with no owner login, for example one that isn’t on Google. The owner opens the link, types this password, and sees only the page for adding discounted products. Nothing else.</p>
      <div className="flex flex-wrap items-center gap-2">
        <input readOnly value={link} className={`${smallInputClass} min-w-[12rem] flex-1`} aria-label="Link to give the owner" onFocus={(e) => e.target.select()} />
        <button type="button" onClick={copy} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>{copied ? "Copied" : "Copy link"}</button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={pw} onChange={(e) => setPw(e.target.value)} placeholder={a.hasPassword ? "New password (at least 6)" : "Choose a password (at least 6)"} maxLength={72} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={`${smallInputClass} min-w-[12rem] flex-1`} aria-label="Password for this shop’s link" />
        <button type="button" disabled={busy || pw.length < 6} onClick={() => send({ password: pw }, a.on ? "New password saved. Anyone signed in before has been signed out." : "Password saved and the link is ON. Give the owner the link and this password.")} className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
          {a.on ? "Change password" : "Save password & switch on"}
        </button>
        {a.on && (
          <button type="button" disabled={busy} onClick={() => send({ on: false }, "Switched off. The link no longer works.")} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>Switch off</button>
        )}
        {!a.on && a.hasPassword && (
          <button type="button" disabled={busy} onClick={() => send({ on: true }, "Switched on with the password set before.")} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>Switch on again</button>
        )}
      </div>
      <p className="text-xs text-muted">You choose the password and tell the owner yourself. It is stored scrambled and can’t be shown again.</p>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </div>
  );
}

/** Per-shop product limit, how many products are live, and how many people tapped each shop. */
export default function AdminDeals({ rows: initial }) {
  const [rows, setRows] = useState(initial);
  const [range, setRange] = useState("30");
  const [sort, setSort] = useState("taps");
  const [open, setOpen] = useState(null); // { id, tab: "products" | "access" }
  const toggleTab = (id, tab) => setOpen((o) => (o && o.id === id && o.tab === tab ? null : { id, tab }));
  const [onlyOn, setOnlyOn] = useState(false);
  const [busyDeal, setBusyDeal] = useState(null);
  const [msg, setMsg] = useState(null);

  const shown = useMemo(() => {
    const list = rows.filter((r) => !onlyOn || r.limit > 0);
    const f = SORTS[sort];
    return [...list].sort((a, b) => (f ? f(b, range) - f(a, range) : 0) || a.name.localeCompare(b.name));
  }, [rows, range, sort, onlyOn]);

  const sum = rows.reduce((s, r) => ({ open: s.open + r.taps[range].open, directions: s.directions + r.taps[range].directions, call: s.call + r.taps[range].call }), { open: 0, directions: 0, call: 0 });

  async function toggle(shopId, d) {
    setBusyDeal(d.id);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/deals/${d.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hidden: !d.hidden }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t change it");
      setRows((all) => all.map((r) => (r.id === shopId ? { ...r, deals: r.deals.map((x) => (x.id === d.id ? { ...x, hidden: json.hidden } : x)) } : r)));
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusyDeal(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">Nearby Deals</h1>
        <p className="text-sm text-muted">Choose which shops can list discounted products, and how many. See how many people opened, got directions to, or called each shop. Each person counts once a day.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-xl bg-stone-200/60 p-1 text-sm" role="group" aria-label="Period">
          {RANGES.map((r) => (
            <button key={r.key} type="button" onClick={() => setRange(r.key)} aria-pressed={range === r.key} className={`rounded-lg px-3 py-1.5 ${range === r.key ? "bg-white font-medium shadow-sm" : "text-stone-600"}`}>
              {r.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          Sort by
          <select value={sort} onChange={(e) => setSort(e.target.value)} className={`${smallInputClass} !w-auto`}>
            <option value="taps">Most taps</option>
            <option value="products">Most products</option>
            <option value="name">Name</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyOn} onChange={(e) => setOnlyOn(e.target.checked)} /> Only shops that are on
        </label>
        <p className="ml-auto text-sm text-muted">
          All shops: <b className="text-ink">{sum.open}</b> opened · <b className="text-ink">{sum.directions}</b> directions · <b className="text-ink">{sum.call}</b> calls
        </p>
      </div>
      {msg && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{msg}</p>}

      <div className={`${card} overflow-x-auto !p-0`}>
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="bg-stone-50 text-xs text-stone-600 uppercase">
            <tr>
              <th className="px-3 py-2">Shop</th>
              <th className="px-3 py-2">Product limit</th>
              <th className="px-3 py-2">Live products</th>
              <th className="px-3 py-2 text-right">Opened</th>
              <th className="px-3 py-2 text-right">Directions</th>
              <th className="px-3 py-2 text-right">Calls</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {shown.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-muted">No shops yet.</td>
              </tr>
            )}
            {shown.map((r) => {
              const t = r.taps[range];
              return (
                <Fragment key={r.id}>
                  <tr className={r.limit > 0 ? "" : "text-stone-500"}>
                    <td className="px-3 py-2">
                      <p className="font-medium text-ink">{r.name}</p>
                      <p className="text-xs text-muted">
                        {r.hasLocation ? `📍 ${r.area}` : r.limit > 0 ? "⚠ no location yet" : "no location"}
                        {r.status === "paused" ? " · paused" : ""}
                      </p>
                    </td>
                    <td className="px-3 py-2">
                      <LimitCell row={r} onSaved={(n) => setRows((all) => all.map((x) => (x.id === r.id ? { ...x, limit: n } : x)))} />
                    </td>
                    <td className="px-3 py-2">{r.deals.length}{r.limit > 0 ? ` / ${r.limit}` : ""}</td>
                    <td className="px-3 py-2 text-right font-semibold">{t.open}</td>
                    <td className="px-3 py-2 text-right font-semibold">{t.directions}</td>
                    <td className="px-3 py-2 text-right font-semibold">{t.call}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button type="button" onClick={() => toggleTab(r.id, "access")} aria-expanded={open?.id === r.id && open.tab === "access"} className={`${btnSecondary} !px-2.5 !py-1 !text-xs`}>
                        Link{r.access.on ? " ✓" : ""}
                      </button>{" "}
                      {r.deals.length > 0 && (
                        <button type="button" onClick={() => toggleTab(r.id, "products")} aria-expanded={open?.id === r.id && open.tab === "products"} className={`${btnSecondary} !px-2.5 !py-1 !text-xs`}>
                          Products
                        </button>
                      )}
                    </td>
                  </tr>
                  {open?.id === r.id && (
                    <tr className="bg-stone-50">
                      <td colSpan={7} className="px-3 py-3">
                        <div className="sticky left-0 w-[calc(100vw-3.5rem)] max-w-3xl">
                        {open.tab === "access" ? (
                          <AccessPanel row={r} onChange={(access) => setRows((all) => all.map((x) => (x.id === r.id ? { ...x, access } : x)))} />
                        ) : (
                        <ul className="space-y-2">
                          {r.deals.map((d) => (
                            <li key={d.id} className="flex items-center gap-3">
                              {d.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={d.imageUrl} alt="" className="size-12 rounded-lg object-cover" />
                              ) : (
                                <span className="grid size-12 place-items-center rounded-lg bg-stone-200" aria-hidden="true">🏷️</span>
                              )}
                              <p className="min-w-0 flex-1 text-sm">
                                <b className={d.hidden ? "line-through" : ""}>{d.name}</b> · {inr(d.newPrice)} {d.oldPrice != null && <s className="text-muted">{inr(d.oldPrice)}</s>} {d.percent != null && `· ${d.percent}% off`}
                                {d.hidden && <span className="ml-2 text-xs font-medium text-amber-800">hidden</span>}
                              </p>
                              <button type="button" onClick={() => toggle(r.id, d)} disabled={busyDeal === d.id} className={`${btnSecondary} !px-2.5 !py-1 !text-xs`}>
                                {d.hidden ? "Show" : "Hide"}
                              </button>
                            </li>
                          ))}
                        </ul>
                        )}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">A limit of 0 keeps the shop out of the app. If you lower a limit, the shop’s newest products stay visible.</p>
    </div>
  );
}
