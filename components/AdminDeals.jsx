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

/** One number the admin sets for a shop (limit, days, or price) with its own Save button. Blank = use the shared rule (days and price only). */
function FieldCell({ row, field, value, placeholder = "", min, max, step, label, onSaved }) {
  const saved = value == null ? "" : String(value);
  const [v, setV] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const changed = v !== saved;
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/deals/shops/${row.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [field]: v }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setV(json[field] == null ? "" : String(json[field]));
      onSaved(json[field] ?? null);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="flex items-center gap-1">
        <input type="number" min={min} max={max} step={step} value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} className={`${smallInputClass} !w-20`} aria-label={`${label} for ${row.name}`} />
        {changed && (
          <button type="button" onClick={save} disabled={busy} className="rounded-lg bg-ink px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
            {busy ? "…" : "Save"}
          </button>
        )}
      </div>
      {err && <p role="alert" className="mt-1 max-w-[12rem] text-xs text-red-700">{err}</p>}
    </div>
  );
}

/** The days limit and the price for all shops at once. A shop can have its own below. */
function SharedRules({ shared, onSaved }) {
  const [days, setDays] = useState(shared.maxDays == null ? "" : String(shared.maxDays));
  const [price, setPrice] = useState(shared.price == null ? "" : String(shared.price));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const changed = days !== (shared.maxDays == null ? "" : String(shared.maxDays)) || price !== (shared.price == null ? "" : String(shared.price));
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/deals/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ maxDays: days, price }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setDays(json.maxDays == null ? "" : String(json.maxDays));
      setPrice(json.price == null ? "" : String(json.price));
      onSaved({ maxDays: json.maxDays, price: json.price });
      setMsg({ ok: true, text: "Saved. It applies to products listed from now on." });
    } catch (e2) {
      setMsg({ ok: false, text: e2.message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className={`${card} space-y-3`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold">Rules for all shops</h2>
        <span className="flex flex-wrap gap-2">
          <a href="/app/admin/deals/promote" className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>📣 Share the app: ad picture + QR ›</a>
          <a href="/app/admin/deals/billing" className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>Billing: what each shop owes ›</a>
        </span>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block text-sm font-medium">
          A product stays listed for at most (days)
          <input type="number" min="1" max="60" step="1" value={days} onChange={(e) => setDays(e.target.value)} placeholder="60" className={`${smallInputClass} mt-1 !w-28`} />
        </label>
        <label className="block text-sm font-medium">
          Price per product per day (₹)
          <input type="number" min="0" max="1000" step="0.5" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0 (free)" className={`${smallInputClass} mt-1 !w-28`} />
        </label>
        <button disabled={busy || !changed} className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Save"}</button>
      </div>
      <p className="text-xs text-muted">
        When the days are up, a product goes off the app by itself and the owner can add it again. Blank means 60 days and free. Each shop can have its own days or price in the table. A change applies only to products listed after it; products already listed keep their days and price.
      </p>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </form>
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
      onChange(json.access, json.limit);
      setPw("");
      setMsg({ ok: true, text: json.limit ? `${okText} The product limit was 0, so it is now ${json.limit}: change it in the table if you want a different number.` : okText });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function sendQrPage(on, field = "on") {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/deals/shops/${row.id}/qr-page`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [field]: on }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      onChange({ ...a, qrPage: json.qrPage, showCount: json.showCount });
      setMsg({ ok: true, text: field === "count" ? (json.showCount ? "The owner now sees how many ratings came in." : "The owner no longer sees the rating numbers.") : json.qrPage ? "Rating QR page switched on for this owner." : "Switched off: the owner sees only the products page." });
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
      {(row.off === "trial_ended" || row.off === "payment_due") && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
          This shop’s {row.off === "trial_ended" ? "free trial" : "paid period"} has ended, so the owner can’t add products and customers don’t see the ones already listed. Extend the plan on the shop’s page.
        </p>
      )}
      {a.on && !(row.limit > 0) && (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          The product limit is 0, so the owner can sign in but can’t add any product. Set the Product limit in the table (for example 5) and save it.
        </p>
      )}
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
      <div className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 bg-white p-3">
        <div className="min-w-0">
          <p className="font-semibold">Rating QR page for this owner</p>
          <p className="mt-0.5 text-xs text-muted">
            {a.qrPage
              ? "ON: after signing in the owner sees a second page with the shop’s rating QR poster, to view, download and print. Nothing else changes."
              : "OFF: the owner sees only the products page. Switch on to give them a second page with the rating QR poster (view, download, print)."}
          </p>
          {a.qrPage && !row.qrSigned && (
            <p className="mt-1 text-xs font-semibold text-amber-800">
              The signed QR is off for this shop, so the poster has the plain link and its ratings won’t count toward the RBT burn.{" "}
              <a href={`/app/admin/shops/${row.id}`} className="underline">Switch it on on the shop’s page</a>.
            </p>
          )}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={Boolean(a.qrPage)}
          aria-label="Rating QR page for this owner"
          data-testid="qr-page-switch"
          disabled={busy || !a.on}
          title={a.on ? "" : "Switch the products-only link on first"}
          onClick={() => sendQrPage(!a.qrPage)}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${a.qrPage ? "bg-emerald-600" : "bg-stone-300"}`}
        >
          <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${a.qrPage ? "translate-x-6" : "translate-x-1"}`} />
        </button>
      </div>
      <div className={`flex items-start justify-between gap-3 rounded-xl border border-stone-200 bg-white p-3 ${a.qrPage ? "" : "opacity-60"}`}>
        <div className="min-w-0">
          <p className="font-semibold">Show the owner how many ratings came in</p>
          <p className="mt-0.5 text-xs text-muted">Only three numbers on the Rating QR page: today, this month and all time. No graph, no stars, no feedback text. Needs the Rating QR page to be on.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={Boolean(a.showCount)}
          aria-label="Show the owner how many ratings came in"
          data-testid="show-count-switch"
          disabled={busy || !a.qrPage}
          onClick={() => sendQrPage(!a.showCount, "count")}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${a.showCount ? "bg-emerald-600" : "bg-stone-300"}`}
        >
          <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${a.showCount ? "translate-x-6" : "translate-x-1"}`} />
        </button>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </div>
  );
}

/** The admin sets where a shop is, for an owner who can't do it from their phone. */
function LocationPanel({ row, onSaved }) {
  const [place, setPlace] = useState("");
  const [area, setArea] = useState(row.loc?.area || "");
  const [address, setAddress] = useState(row.loc?.address || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const body = place.trim() ? { place, area, address } : { lat: row.loc?.lat, lng: row.loc?.lng, area, address };
      const res = await fetch(`/api/admin/deals/shops/${row.id}/location`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      onSaved(json.location);
      setPlace("");
      setMsg({ ok: true, text: "Location saved. The shop now shows on the map in the customer app." });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 text-sm">
      <p>
        <b>Shop location</b>:{" "}
        {row.loc ? (
          <span>
            📍 {row.loc.area} <span className="text-muted">({row.loc.lat}, {row.loc.lng})</span>{" "}
            <a href={`https://www.google.com/maps?q=${row.loc.lat},${row.loc.lng}`} target="_blank" rel="noreferrer" className="underline">check on map</a>
          </span>
        ) : (
          <span className="font-semibold text-amber-800">not set yet</span>
        )}
      </p>
      <p className="text-xs text-muted">For an owner who can’t share the location from the phone. In Google Maps open the shop, long-press or search it, copy the link from the address bar (the long one) or the numbers (like 23.0300, 72.5200), and paste it here. Leave the box empty to change only the area name.</p>
      <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Google Maps link, or 23.0300, 72.5200" maxLength={600} aria-label="Google Maps link or coordinates" data-testid="loc-place" className={`${smallInputClass} w-full`} />
      <div className="grid gap-2 sm:grid-cols-2">
        <input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Area and city, e.g. Satellite, Ahmedabad" maxLength={60} aria-label="Area and city" data-testid="loc-area" className={smallInputClass} />
        <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address (optional)" maxLength={160} aria-label="Address" className={smallInputClass} />
      </div>
      <button type="submit" disabled={busy || (!place.trim() && !row.loc)} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>Save location</button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </form>
  );
}

/** Per-shop product limit, how many products are live, and how many people tapped each shop. */
export default function AdminDeals({ rows: initial, shared: initialShared }) {
  const [rows, setRows] = useState(initial);
  const [shared, setShared] = useState(initialShared);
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

      <SharedRules shared={shared} onSaved={setShared} />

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
        <table className="w-full min-w-[52rem] text-left text-sm">
          <thead className="bg-stone-50 text-xs text-stone-600 uppercase">
            <tr>
              <th className="px-3 py-2">Shop</th>
              <th className="px-3 py-2">Product limit</th>
              <th className="px-3 py-2">Days limit</th>
              <th className="px-3 py-2">₹ / product / day</th>
              <th className="px-3 py-2">Live products</th>
              <th className="px-3 py-2 text-right">Opened</th>
              <th className="px-3 py-2 text-right">Directions</th>
              <th className="px-3 py-2 text-right">Calls</th>
              <th className="px-3 py-2 text-right" title="Customers who liked, shared or opened this shop’s products (all its products, counted once per person)">❤️ ↗️ 👆 on products</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {shown.length === 0 && (
              <tr>
                <td colSpan={10} className="px-3 py-6 text-center text-muted">No shops yet.</td>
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
                        {r.off === "paused" ? " · paused" : ""}
                        {r.off === "trial_ended" || r.off === "payment_due" ? <span className="font-semibold text-red-700"> · ⚠ plan ended</span> : null}
                      </p>
                    </td>
                    <td className="px-3 py-2">
                      <FieldCell key={r.limit} row={r} field="dealsLimit" label="Product limit" value={r.limit} min="0" max="50" step="1" onSaved={(n) => setRows((all) => all.map((x) => (x.id === r.id ? { ...x, limit: n } : x)))} />
                    </td>
                    <td className="px-3 py-2">
                      <FieldCell row={r} field="maxDays" label="Days limit" value={r.maxDays} placeholder={String(shared.maxDays ?? 60)} min="1" max="60" step="1" onSaved={(n) => setRows((all) => all.map((x) => (x.id === r.id ? { ...x, maxDays: n } : x)))} />
                    </td>
                    <td className="px-3 py-2">
                      <FieldCell row={r} field="price" label="Price per product per day" value={r.price} placeholder={String(shared.price ?? 0)} min="0" max="1000" step="0.5" onSaved={(n) => setRows((all) => all.map((x) => (x.id === r.id ? { ...x, price: n } : x)))} />
                    </td>
                    <td className="px-3 py-2">{r.deals.length}{r.limit > 0 ? ` / ${r.limit}` : ""}</td>
                    <td className="px-3 py-2 text-right font-semibold">{t.open}</td>
                    <td className="px-3 py-2 text-right font-semibold">{t.directions}</td>
                    <td className="px-3 py-2 text-right font-semibold">{t.call}</td>
                    <td className="px-3 py-2 text-right text-xs font-semibold whitespace-nowrap" data-testid="shop-reactions">
                      ❤️ {r.reacts.likes} · ↗️ {r.reacts.shares} · 👆 {r.reacts.clicks}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button type="button" onClick={() => toggleTab(r.id, "access")} aria-expanded={open?.id === r.id && open.tab === "access"} className={`${btnSecondary} !px-2.5 !py-1 !text-xs`}>
                        Link{r.access.on ? " ✓" : ""}
                      </button>{" "}
                      {r.access.on && (
                        <>
                          <button type="button" onClick={() => toggleTab(r.id, "location")} aria-expanded={open?.id === r.id && open.tab === "location"} className={`${btnSecondary} !px-2.5 !py-1 !text-xs`}>
                            Location{r.hasLocation ? " ✓" : ""}
                          </button>{" "}
                        </>
                      )}
                      {r.deals.length > 0 && (
                        <button type="button" onClick={() => toggleTab(r.id, "products")} aria-expanded={open?.id === r.id && open.tab === "products"} className={`${btnSecondary} !px-2.5 !py-1 !text-xs`}>
                          Products
                        </button>
                      )}
                    </td>
                  </tr>
                  {open?.id === r.id && (
                    <tr className="bg-stone-50">
                      <td colSpan={10} className="px-3 py-3">
                        <div className="sticky left-0 w-[calc(100vw-3.5rem)] max-w-3xl">
                        {open.tab === "access" ? (
                          <AccessPanel row={r} onChange={(access, limit) => setRows((all) => all.map((x) => (x.id === r.id ? { ...x, access, ...(limit ? { limit } : {}) } : x)))} />
                        ) : open.tab === "location" ? (
                          <LocationPanel key={`${r.loc?.lat},${r.loc?.lng}`} row={r} onSaved={(loc) => setRows((all) => all.map((x) => (x.id === r.id ? { ...x, loc, hasLocation: true, area: loc.area } : x)))} />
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
      <p className="text-xs text-muted">A limit of 0 keeps the shop out of the app. If you lower a limit, the shop’s newest products stay visible. Greyed numbers in the days and price boxes are the shared rule; type a number to give one shop its own, and clear the box to go back to the shared rule. Price 0 means free for that shop.</p>
    </div>
  );
}
