"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FieldCell } from "@/components/AdminLariParts";
import Pagination from "@/components/Pagination";
import { btnSecondary, card, smallInputClass } from "@/components/ui";

const RANGES = [
  { key: "7", label: "7 days" },
  { key: "30", label: "30 days" },
  { key: "all", label: "All time" },
];
const inr = (n) => (n == null ? "" : `₹${Number(n).toLocaleString("en-IN")}`);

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

/** Product-photo slots: how many product photos a shop may keep stored at once. Off until switched on here; a shop can have its own number in the table. */
function PhotoSlotSwitch({ shared, onSaved }) {
  const [slots, setSlots] = useState(shared.slots == null ? "" : String(shared.slots));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  async function send(body) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/deals/photo-slots", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      onSaved({ ...(json.on !== undefined ? { slotsOn: json.on } : {}), ...("slots" in json ? { slots: json.slots } : {}) });
      if ("slots" in json) setSlots(json.slots == null ? "" : String(json.slots));
      setMsg({ ok: true, text: "Saved." });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }
  const changed = slots !== (shared.slots == null ? "" : String(shared.slots));
  return (
    <section className={`${card} space-y-3`} data-testid="photo-slots">
      <h2 className="text-base font-bold">Photo slots</h2>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5" checked={Boolean(shared.slotsOn)} disabled={busy} onChange={(e) => send({ on: e.target.checked })} data-testid="slots-on" />
        <span>Limit how many product photos each shop can keep stored at once. Deleting a product frees its slot at once, and using an earlier photo costs no new slot. Off until you switch it on.</span>
      </label>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block text-sm font-medium">
          Slots per shop
          <input type="number" min="1" max="500" step="1" value={slots} onChange={(e) => setSlots(e.target.value)} placeholder="50" className={`${smallInputClass} mt-1 !w-28`} data-testid="slots-number" />
        </label>
        <button type="button" disabled={busy || !changed} onClick={() => send({ slots })} className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" data-testid="slots-save">{busy ? "Saving…" : "Save"}</button>
      </div>
      <p className="text-xs text-muted">Blank means 50. Each shop can have its own number in the table below (for example 100 for a vegetable seller). While this is on, a shop can also upload at most 100 new photos a day.</p>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </section>
  );
}

/** The two switches of the walking help in the app (both off until turned on here). */
function GuideSwitches({ initial }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  async function flip(key, value) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/deals/guide", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [key]: value }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setOn({ walk: json.walk, compass: json.compass });
      setMsg({ ok: true, text: "Saved. Customers see the change within about a minute." });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={`${card} space-y-3`} data-testid="guide-switches">
      <h2 className="text-base font-bold">Walking help in the app</h2>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={on.walk} disabled={busy} onChange={(e) => flip("walk", e.target.checked)} data-testid="guide-walk" />
        <span><b>Walk preview.</b> Before Maps opens, the customer sees an animated path, the walking time, whether the shop is open and the shop photo. Owners can add a landmark line and an entrance photo (they show here).</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={on.compass} disabled={busy} onChange={(e) => flip("compass", e.target.checked)} data-testid="guide-compass" />
        <span><b>Guide me + arrival count.</b> A live arrow and distance to the shop (asks for the phone’s location and compass only when tapped), and an anonymous count of people who arrived, shown on the Trending page.</span>
      </label>
      <p className="text-xs text-muted">Both are off until you turn them on. Directions taps are counted when the customer presses “Start walking”.</p>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </section>
  );
}

/** Per-shop product limit, how many products are live, and how many people tapped each shop. */
export default function AdminDeals({ rows: initial, shared: initialShared, guide: initialGuide, view, children }) {
  const router = useRouter();
  const [rows, setRows] = useState(initial);
  const [shared, setShared] = useState(initialShared);
  const { range, sort, on: onlyOn, q, page, pages, total: shopTotal, per, summary: sum } = view;
  const [search, setSearch] = useState(q);
  // The period, sort, search and page live in the address (the server reads every shop, 25 at a time).
  const go = (patch) => {
    const next = { q, sort, range, on: onlyOn ? "1" : "", page: 1, ...patch };
    const qs = new URLSearchParams();
    if (next.q) qs.set("q", next.q);
    if (next.sort !== "taps") qs.set("sort", next.sort);
    if (next.range !== "30") qs.set("range", next.range);
    if (next.on) qs.set("on", "1");
    if (next.page > 1) qs.set("page", String(next.page));
    router.push(`/app/admin/deals${qs.size ? `?${qs}` : ""}`);
  };
  const [open, setOpen] = useState(null); // { id, tab: "products" | "access" }
  const toggleTab = (id, tab) => setOpen((o) => (o && o.id === id && o.tab === tab ? null : { id, tab }));
  const [busyDeal, setBusyDeal] = useState(null);
  const [msg, setMsg] = useState(null);

  const shown = rows;

  async function setVeg(shopId, on) {
    setMsg(null);
    setRows((all) => all.map((r) => (r.id === shopId ? { ...r, veg: on } : r)));
    try {
      const res = await fetch(`/api/admin/deals/shops/${shopId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vegShop: on }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Couldn’t save");
    } catch (e) {
      setRows((all) => all.map((r) => (r.id === shopId ? { ...r, veg: !on } : r)));
      setMsg(e.message);
    }
  }

  async function setGuideHidden(shopId, hidden) {
    setMsg(null);
    setRows((all) => all.map((r) => (r.id === shopId && r.find ? { ...r, find: { ...r.find, hidden } } : r)));
    try {
      const res = await fetch(`/api/admin/deals/shops/${shopId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ guideHidden: hidden }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Couldn’t save");
    } catch (e) {
      setRows((all) => all.map((r) => (r.id === shopId && r.find ? { ...r, find: { ...r.find, hidden: !hidden } } : r)));
      setMsg(e.message);
    }
  }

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

      {/* The settings that apply to every shop sit in one closed box, so the shops (what is opened most) come first. Nothing inside is changed. */}
      <details className="group" data-testid="shared-settings">
        <summary className={`${card} flex cursor-pointer list-none items-center justify-between gap-3 !py-3`}>
          <span>
            <span className="block text-base font-bold">⚙️ Settings for all shops</span>
            <span className="block text-xs text-muted">
              Listed {shared.maxDays ?? 60} days · {shared.price ? `₹${shared.price} per product per day` : "free"} · photo slots {shared.slotsOn ? "on" : "off"} · walking help · new options
            </span>
          </span>
          <span aria-hidden="true" className="text-stone-500 transition group-open:rotate-180">▾</span>
        </summary>
        <div className="mt-3 space-y-5">
          {children}
          <SharedRules shared={shared} onSaved={(v) => setShared((s) => ({ ...s, ...v }))} />
          <PhotoSlotSwitch shared={shared} onSaved={(v) => setShared((s) => ({ ...s, ...v }))} />
          <GuideSwitches initial={initialGuide} />
        </div>
      </details>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-xl bg-stone-200/60 p-1 text-sm" role="group" aria-label="Period">
          {RANGES.map((r) => (
            <button key={r.key} type="button" onClick={() => go({ range: r.key })} aria-pressed={range === r.key} className={`rounded-lg px-3 py-1.5 ${range === r.key ? "bg-white font-medium shadow-sm" : "text-stone-600"}`}>
              {r.label}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          Sort by
          <select value={sort} onChange={(e) => go({ sort: e.target.value })} className={`${smallInputClass} !w-auto`}>
            <option value="taps">Most taps</option>
            <option value="products">Most products</option>
            <option value="name">Name</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyOn} onChange={(e) => go({ on: e.target.checked ? "1" : "" })} /> Only shops that are on
        </label>
        <form onSubmit={(e) => { e.preventDefault(); go({ q: search.trim() }); }} className="flex items-center gap-2" role="search">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} maxLength={60} placeholder="Search shop, link or area" aria-label="Search shops" className={`${smallInputClass} !w-56`} data-testid="deals-search" />
          <button className={`${btnSecondary} !px-3 !py-2`}>Search</button>
        </form>
        <p className="ml-auto text-sm text-muted">
          All shops: <b className="text-ink">{sum.open}</b> opened · <b className="text-ink">{sum.directions}</b> directions · <b className="text-ink">{sum.call}</b> calls
        </p>
      </div>
      {msg && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{msg}</p>}

      <div className={`${card} relative overflow-x-auto !p-0 max-lg:overflow-visible max-lg:!rounded-none max-lg:!bg-transparent max-lg:!shadow-none max-lg:!ring-0`}>
        <table className="w-full text-left text-sm max-lg:block lg:min-w-[46rem]">
          <thead className="bg-stone-50 text-xs text-stone-600 uppercase max-lg:hidden">
            <tr>
              <th className="px-3 py-2">Shop</th>
              <th className="px-3 py-2">Product limit</th>
              <th className="px-3 py-2">Days limit</th>
              <th className="px-3 py-2">₹ / product / day</th>
              <th className="px-3 py-2">Live products</th>
              <th className="px-3 py-2" title="How many people opened the shop, got directions or called (each person once a day), and how many liked, shared or opened its products">Customers</th>
              <th className="px-3 py-2"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 max-lg:block max-lg:space-y-3 max-lg:divide-y-0">
            {shown.length === 0 && (
              <tr className="max-lg:block">
                <td colSpan={7} className="max-lg:block px-3 py-6 text-center text-muted">{q || onlyOn ? "No shop matches." : "No shops yet."}</td>
              </tr>
            )}
            {shown.map((r) => {
              const t = r.taps[range];
              return (
                <Fragment key={r.id}>
                  <tr className={`max-lg:grid max-lg:grid-cols-2 sm:max-lg:grid-cols-4 max-lg:items-start max-lg:gap-x-3 max-lg:gap-y-3 max-lg:rounded-2xl max-lg:bg-white max-lg:p-4 max-lg:shadow-sm max-lg:ring-1 max-lg:ring-stone-200 ${r.limit > 0 ? "" : "text-stone-500"}`}>
                    <td className="px-3 py-2 max-lg:block max-lg:p-0 max-lg:col-span-full">
                      <p className="font-medium break-words text-ink max-lg:text-base">{r.name}</p>
                      <p className="text-xs text-muted">
                        {r.hasLocation ? `📍 ${r.area}` : r.limit > 0 ? "⚠ no location yet" : "no location"}
                        {r.off === "paused" ? " · paused" : ""}
                        {r.off === "trial_ended" || r.off === "payment_due" ? <span className="font-semibold text-red-700"> · ⚠ plan ended</span> : null}
                      </p>
                      <label className="mt-1 flex items-center gap-1.5 text-xs whitespace-nowrap text-stone-700" title="Its products with no type count as vegetables & fruit for the morning notification">
                        <input type="checkbox" checked={r.veg} onChange={(e) => setVeg(r.id, e.target.checked)} data-testid="veg-switch" /> 🥬 Vegetable shop
                      </label>
                      {r.find && (
                        <div className="mt-1 flex items-start gap-2 text-xs text-stone-700" data-testid="find-row">
                          {r.find.entrance && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={r.find.entrance} alt="Entrance" className="size-10 shrink-0 rounded-md object-cover ring-1 ring-stone-200" />
                          )}
                          <div>
                            {r.find.landmark && <p className="max-w-[16rem] break-words">📍 {r.find.landmark}</p>}
                            <label className="flex items-center gap-1.5 whitespace-nowrap">
                              <input type="checkbox" checked={r.find.hidden} onChange={(e) => setGuideHidden(r.id, e.target.checked)} data-testid="find-hide" /> Hide from customers
                            </label>
                          </div>
                        </div>
                      )}
                    </td>
                    <td data-label="Product limit" className="px-3 py-2 max-lg:block max-lg:p-0 max-lg:before:mb-1 max-lg:before:block max-lg:before:text-xs max-lg:before:text-muted max-lg:before:content-[attr(data-label)]">
                      <FieldCell key={r.limit} row={r} field="dealsLimit" label="Product limit" value={r.limit} min="0" max="50" step="1" onSaved={(n) => setRows((all) => all.map((x) => (x.id === r.id ? { ...x, limit: n } : x)))} />
                      {shared.slotsOn && r.limit > 0 && (
                        <div className="mt-2" data-testid="photo-slots-cell">
                          <p className="text-xs text-muted">Photo slots · using {r.photosUsed}</p>
                          <FieldCell row={r} field="photoSlots" label="Photo slots" value={r.photoSlots} placeholder={String(shared.slots ?? 50)} min="1" max="500" step="1" onSaved={(n) => setRows((all) => all.map((x) => (x.id === r.id ? { ...x, photoSlots: n } : x)))} />
                        </div>
                      )}
                    </td>
                    <td data-label="Days limit" className="px-3 py-2 max-lg:block max-lg:p-0 max-lg:before:mb-1 max-lg:before:block max-lg:before:text-xs max-lg:before:text-muted max-lg:before:content-[attr(data-label)]">
                      <FieldCell row={r} field="maxDays" label="Days limit" value={r.maxDays} placeholder={String(shared.maxDays ?? 60)} min="1" max="60" step="1" onSaved={(n) => setRows((all) => all.map((x) => (x.id === r.id ? { ...x, maxDays: n } : x)))} />
                    </td>
                    <td data-label="₹ per product per day" className="px-3 py-2 max-lg:block max-lg:p-0 max-lg:before:mb-1 max-lg:before:block max-lg:before:text-xs max-lg:before:text-muted max-lg:before:content-[attr(data-label)]">
                      <FieldCell row={r} field="price" label="Price per product per day" value={r.price} placeholder={String(shared.price ?? 0)} min="0" max="1000" step="0.5" onSaved={(n) => setRows((all) => all.map((x) => (x.id === r.id ? { ...x, price: n } : x)))} />
                    </td>
                    <td data-label="Live products" className="px-3 py-2 max-lg:block max-lg:p-0 max-lg:before:mb-1 max-lg:before:block max-lg:before:text-xs max-lg:before:text-muted max-lg:before:content-[attr(data-label)]">{r.deals.length}{r.limit > 0 ? ` / ${r.limit}` : ""}</td>
                    <td data-label="Customers" className="px-3 py-2 max-lg:block max-lg:p-0 max-lg:before:mb-1 max-lg:before:block max-lg:before:text-xs max-lg:before:text-muted max-lg:before:content-[attr(data-label)] text-xs text-stone-700 max-lg:col-span-full">
                      <p className="flex flex-wrap gap-x-2 font-semibold text-ink" data-testid="shop-taps"><span className="whitespace-nowrap">{t.open} opened</span><span className="whitespace-nowrap">· {t.directions} directions</span><span className="whitespace-nowrap">· {t.call} calls</span></p>
                      <p className="mt-1 whitespace-nowrap" data-testid="shop-reactions" title="Customers who liked, shared or opened this shop’s products (all its products, counted once per person)">
                        ❤️ {r.reacts.likes} · ↗️ {r.reacts.shares} · 👆 {r.reacts.clicks} <span className="text-muted">on products</span>
                      </p>
                    </td>
                    <td className="px-3 py-2 max-lg:block max-lg:p-0 text-right whitespace-nowrap max-lg:col-span-full max-lg:flex max-lg:gap-2 max-lg:[&>*]:min-h-11 max-lg:[&>*]:flex-1 max-lg:[&>*]:justify-center">
                      <Link href={`/app/admin/shops/${r.id}?tab=lari`} className={`${btnSecondary} !px-2.5 !py-1 !text-xs`} title="Password link, QR page, location, limits and products for this shop">
                        Manage{r.access.on ? " ✓" : ""}
                      </Link>{" "}
                      {r.deals.length > 0 && (
                        <button type="button" onClick={() => toggleTab(r.id, "products")} aria-expanded={open?.id === r.id && open.tab === "products"} className={`${btnSecondary} !px-2.5 !py-1 !text-xs`}>
                          Products
                        </button>
                      )}
                    </td>
                  </tr>
                  {open?.id === r.id && (
                    <tr className="bg-stone-50 max-lg:block max-lg:rounded-2xl max-lg:ring-1 max-lg:ring-stone-200">
                      <td colSpan={7} className="px-3 py-3 max-lg:block">
                        <div className="sticky left-0 max-w-3xl lg:w-[calc(100vw-3.5rem)]">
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
      <Pagination page={page} pages={pages} total={shopTotal} pageSize={per} onChange={(n) => go({ page: n })} noun="shops" />
      <p className="text-xs text-muted">A limit of 0 keeps the shop out of the app. If you lower a limit, the shop’s newest products stay visible. Greyed numbers in the days and price boxes are the shared rule; type a number to give one shop its own, and clear the box to go back to the shared rule. Price 0 means free for that shop.</p>
    </div>
  );
}
