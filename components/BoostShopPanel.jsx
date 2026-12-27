"use client";

import Link from "next/link";
import { useState } from "react";
import { card, smallInputClass } from "./ui";

/** Admin, on one shop: whether this shop sees the Boost page, plus a discount and free boosts just for it. Off by default. */
export default function BoostShopPanel({ shopId, on: on0, discountPct: d0, free: f0 }) {
  const [on, setOn] = useState(on0);
  const [discount, setDiscount] = useState(d0 || "");
  const [free, setFree] = useState(f0 || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function save(patch, okText) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/shops/${shopId}/boost`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setOn(json.on);
      setDiscount(json.discountPct || "");
      setFree(json.free || "");
      setMsg({ ok: true, text: okText });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${card} space-y-3`} data-testid="boost-shop-panel">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">🚀 Boost page</h2>
          <p className="mt-1 text-xs text-muted">
            Lets this shop pay to be shown first in Nearby Deals, or to put its own picture on the home banner. Off until you switch it on. Prices, areas and requests are in{" "}
            <Link href="/app/admin/deals/boost" className="underline">Deals → Boost</Link>.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Boost page for this shop"
          disabled={busy}
          onClick={() => save({ on: !on }, on ? "Switched off. The owner no longer sees the Boost page." : "Switched on. The owner now sees the Boost page.")}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${on ? "bg-emerald-600" : "bg-stone-300"}`}
        >
          <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-6" : "translate-x-1"}`} />
        </button>
      </div>
      {on && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs font-medium">
            Discount for this shop (%)
            <input value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="numeric" className={`${smallInputClass} mt-1 !w-24`} />
          </label>
          <label className="text-xs font-medium">
            Free boosts left (set the number)
            <input value={free} onChange={(e) => setFree(e.target.value)} inputMode="numeric" className={`${smallInputClass} mt-1 !w-24`} />
          </label>
          <button type="button" disabled={busy} onClick={() => save({ discountPct: discount, free }, "Saved.")} className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
            Save
          </button>
        </div>
      )}
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
          {msg.text}
        </p>
      )}
    </section>
  );
}
