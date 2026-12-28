"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { call, Note, Switch } from "@/components/AdminBoostBits";
import { card, smallInputClass } from "./ui";

const SHOW = 80;

/** Step 2 of the Boost page: which shops can use Boost. Only the shops switched on see the Boost page. Off by default. */
export default function AdminBoostShops({ shops, setShops }) {
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState(null);

  async function saveShop(s, patch) {
    setMsg(null);
    try {
      const j = await call(`/api/admin/shops/${s.id}/boost`, "PATCH", patch);
      setShops((list) => list.map((x) => (x.id === s.id ? { ...x, boostOn: j.on, discountPct: j.discountPct, free: j.free } : x)));
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    }
  }
  const matching = useMemo(() => {
    const t = q.trim().toLowerCase();
    const list = t ? shops.filter((s) => `${s.name} ${s.slug} ${s.area}`.toLowerCase().includes(t)) : shops;
    return [...list].sort((a, b) => Number(b.boostOn) - Number(a.boostOn) || a.name.localeCompare(b.name));
  }, [shops, q]);
  const shown = matching.slice(0, SHOW);
  const onCount = shops.filter((s) => s.boostOn).length;

  return (
    <section className={`${card} space-y-4`} data-testid="boost-shops">
      <div>
        <h2 className="text-lg font-semibold">Which shops can use Boost?</h2>
        <p className="text-sm text-stone-600">A shop sees the 🚀 Boost page only when you switch it on here. Everyone else doesn’t see it at all. <b>{onCount}</b> switched on.</p>
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a shop by name or area" className={`${smallInputClass} w-full`} aria-label="Search shops" />
      <Note msg={msg} />
      <div className="divide-y divide-stone-100">
        {shown.map((s) => (
          <div key={s.id} className="space-y-2 py-3" data-testid="boost-shop-row">
            <div className="flex items-center gap-3">
              <Switch on={s.boostOn} label={`Boost for ${s.name}`} onClick={() => saveShop(s, { on: !s.boostOn })} testid={`boost-shop-${s.slug}`} />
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
        {!shown.length && <p className="py-3 text-sm text-muted">No shop found. Only shops with Nearby Deals switched on are listed.</p>}
      </div>
      {matching.length > SHOW && <p className="text-xs text-muted">Showing {SHOW} of {matching.length}. Type a name to find a shop.</p>}
    </section>
  );
}
