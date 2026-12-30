"use client";

import { useState } from "react";
import { AccessPanel, CategoryPanel, FeePanel, FieldCell, HelpPhonePanel, LocationPanel, ShopPhonePanel } from "@/components/AdminLariParts";
import { DEAL_CATEGORIES } from "@/lib/dealsCore";
import { btnSecondary, card } from "@/components/ui";

const inr = (n) => (n == null ? "" : `₹${Number(n).toLocaleString("en-IN")}`);

/** A labelled card that holds several related settings, one under the other, with a thin line between them. (Outside the page component so typing in a box is never reset.) */
function Group({ title, children }) {
  return (
    <div className="space-y-2">
      <p className="px-1 text-xs font-bold tracking-wide text-stone-500 uppercase">{title}</p>
      <section className={`${card} divide-y divide-stone-200 [&>*]:py-5 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0`}>{children}</section>
    </div>
  );
}

/**
 * Everything for one shop's Deals / products-only (lari wala) setup, in one place:
 * product rules, the password link and its extras, the location, and the products with Hide/Show.
 */
export default function AdminLariTab({ initial, shared, categories = DEAL_CATEGORIES }) {
  const [r, setR] = useState(initial);
  const [busyDeal, setBusyDeal] = useState(null);
  const [msg, setMsg] = useState(null);
  const set = (patch) => setR((x) => ({ ...x, ...patch }));

  async function toggle(d) {
    setBusyDeal(d.id);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/deals/${d.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hidden: !d.hidden }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t change it");
      setR((x) => ({ ...x, deals: x.deals.map((y) => (y.id === d.id ? { ...y, hidden: json.hidden } : y)) }));
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusyDeal(null);
    }
  }

  return (
    <div className="space-y-5">
      <Group title="Limits and price">
      <div className="space-y-3">
        <h2 className="font-semibold">Product rules for this shop</h2>
        <div className="flex flex-wrap gap-x-8 gap-y-3 text-sm">
          <label className="space-y-1">
            <span className="block text-xs text-muted">Product limit (0 = not in the app)</span>
            <FieldCell key={r.limit} row={r} field="dealsLimit" label="Product limit" value={r.limit} min="0" max="50" step="1" onSaved={(n) => set({ limit: n })} />
            {r.fee == null && Number(r.price ?? shared.price) > 0 && <span className="block max-w-52 text-xs text-muted">Lowering it hides products from customers, but those already listed are still charged until their last day.</span>}
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-muted">Days a product stays</span>
            <FieldCell row={r} field="maxDays" label="Days limit" value={r.maxDays} placeholder={String(shared.maxDays ?? 60)} min="1" max="60" step="1" onSaved={(n) => set({ maxDays: n })} />
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-muted">₹ per product per day</span>
            <FieldCell row={r} field="price" label="Price per product per day" value={r.price} placeholder={String(shared.price ?? 0)} min="0" max="1000" step="0.5" onSaved={(n) => set({ price: n })} />
          </label>
          <label className="space-y-1">
            <span className="block text-xs text-muted">Photo slots (stored product photos){shared.slotsOn ? "" : " – switched off for all shops"}</span>
            <FieldCell row={r} field="photoSlots" label="Photo slots" value={r.photoSlots} placeholder={String(shared.slots ?? 50)} min="1" max="500" step="1" onSaved={(n) => set({ photoSlots: n })} />
            <span className="block text-xs text-muted" data-testid="photos-used">Using {r.photosUsed ?? 0}{shared.slotsOn ? ` of ${r.photoSlots ?? shared.slots ?? 50}` : ""}</span>
          </label>
        </div>
        <p className="text-xs text-muted">Greyed numbers are the rule shared by all shops. Type a number to give this shop its own.{r.fee != null && <b className="text-amber-800"> This shop has a fixed monthly price below, so the per-product price is not used.</b>}</p>
        <p className="text-sm">
          Live products: <b>{r.deals.length}{r.limit > 0 ? ` / ${r.limit}` : ""}</b> · ❤️ {r.reacts.likes} · ↗️ {r.reacts.shares} · 👆 {r.reacts.clicks}
        </p>
      </div>

        {r.access.hasPassword && <FeePanel row={r} onSaved={({ fee, due }) => set({ fee, due })} />}
      </Group>

      <Group title="Password link">
        <AccessPanel row={r} onChange={(access, limit) => set({ access: { ...r.access, ...access }, ...(limit ? { limit } : {}) })} />
        {r.access.hasPassword && <HelpPhonePanel row={r} onSaved={(helpPhone) => set({ access: { ...r.access, helpPhone } })} />}
      </Group>

      {r.access.on && (
        <Group title="What the app shows about this shop">
          <CategoryPanel row={r} categories={categories} onSaved={(dealsCat) => set({ dealsCat })} />
          <ShopPhonePanel row={r} onSaved={(publicPhone) => set({ publicPhone })} />
          <LocationPanel row={r} onSaved={(loc) => set({ loc, hasLocation: true, area: loc.area })} />
        </Group>
      )}

      <section className={`${card} space-y-3`}>
        <h2 className="font-semibold">Products</h2>
        {msg && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{msg}</p>}
        {r.deals.length === 0 ? (
          <p className="text-sm text-muted">No live products.</p>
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
                <button type="button" onClick={() => toggle(d)} disabled={busyDeal === d.id} className={`${btnSecondary} !px-2.5 !py-1 !text-xs`}>
                  {d.hidden ? "Show" : "Hide"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
