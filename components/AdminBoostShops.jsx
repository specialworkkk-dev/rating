"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { call, Note, Switch } from "@/components/AdminBoostBits";
import useShopSearch from "@/components/useShopSearch";
import { boostOrder } from "@/lib/shopSearchCore";
import { card, smallInputClass } from "./ui";

const SHOW = 80;

/**
 * Step 2 of the Boost page: which shops can use Boost. Only the shops switched on see the Boost page. Off by default.
 * `first`: { rows, total } as the page came with; `changed`: the shops changed since, by id, as the server answered.
 */
export default function AdminBoostShops({ first, changed, setChanged, onCount, setOnCount }) {
  const { q, setQ, rows, total, loading, error, retry } = useShopSearch("boost", first);
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(null); // the shop whose switch is being saved

  async function saveShop(s, patch) {
    setMsg(null);
    if ("on" in patch) setSaving(s.id);
    try {
      const j = await call(`/api/admin/shops/${s.id}/boost`, "PATCH", patch);
      setChanged((c) => ({ ...c, [s.id]: { ...s, boostOn: j.on, discountPct: j.discountPct, free: j.free } }));
      setOnCount(j.onCount);
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      if ("on" in patch) setSaving(null);
    }
  }
  const shown = useMemo(() => {
    const list = rows.map((s) => changed[s.id] || s);
    // A shop found by its name and switched on now belongs at the top of the whole list too, also when that list came without it.
    if (!q.trim()) list.push(...Object.values(changed).filter((c) => c.boostOn && !rows.some((s) => s.id === c.id)));
    return list.sort(boostOrder).slice(0, SHOW);
  }, [rows, changed, q]);

  return (
    <section className={`${card} space-y-4`} data-testid="boost-shops">
      <div>
        <h2 className="text-lg font-semibold">Which shops can use Boost?</h2>
        <p className="text-sm text-stone-600">A shop sees the 🚀 Boost page only when you switch it on here. Everyone else doesn’t see it at all. <b>{onCount}</b> switched on.</p>
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a shop by name or area" className={`${smallInputClass} w-full`} aria-label="Search shops" maxLength={80} />
      <Note msg={msg} />
      {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{error} <button type="button" onClick={retry} className="font-semibold underline">Try again</button></p>}
      <div className={`divide-y divide-stone-100 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
        {shown.map((s) => (
          <div key={s.id} className="space-y-2 py-3" data-testid="boost-shop-row">
            <div className="flex items-center gap-3">
              <Switch on={s.boostOn} label={`Boost for ${s.name}`} disabled={saving === s.id} onClick={() => saveShop(s, { on: !s.boostOn })} testid={`boost-shop-${s.slug}`} />
              <Link href={`/app/admin/shops/${s.id}`} className="min-w-0 flex-1 truncate text-sm font-semibold hover:underline">
                {s.name} <span className="text-xs font-normal text-muted">{s.area}</span>
              </Link>
              <span className={`text-xs font-bold ${s.boostOn ? "text-emerald-700" : "text-stone-400"}`}>{s.boostOn ? "ON" : "off"}</span>
            </div>
            {s.boostOn && (
              <div className="ml-[3.75rem] flex flex-wrap gap-3 rounded-xl bg-stone-50 px-3 py-2 ring-1 ring-stone-200">
                <label className="text-xs font-medium">
                  Discount for this shop (%)
                  <input defaultValue={s.discountPct || ""} onBlur={(e) => e.target.value !== String(s.discountPct || "") && saveShop(s, { discountPct: e.target.value })} inputMode="numeric" placeholder="none" className={`${smallInputClass} mt-0.5 !w-24`} />
                </label>
                <label className="text-xs font-medium">
                  Free boosts left
                  <input defaultValue={s.free || ""} onBlur={(e) => e.target.value !== String(s.free || "") && saveShop(s, { free: e.target.value })} inputMode="numeric" placeholder="none" className={`${smallInputClass} mt-0.5 !w-24`} />
                </label>
              </div>
            )}
          </div>
        ))}
        {!shown.length && loading && <p className="py-3 text-sm text-muted">Searching…</p>}
        {!shown.length && !loading && !error && <p className="py-3 text-sm text-muted">No shop found. Only shops with Nearby Deals switched on are listed.</p>}
      </div>
      {total > shown.length && !loading && <p className="text-xs text-muted">Showing {shown.length} of {total.toLocaleString("en-IN")}. Type a name to find a shop.</p>}
    </section>
  );
}
