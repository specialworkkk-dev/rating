"use client";

import { useState } from "react";
import { inputClass } from "@/components/ui";
import { fmtRs } from "@/lib/dealsBillingCore";
import { DEAL_CATEGORIES, istToday, typedPriceBox, workOutPrices } from "@/lib/dealsCore";
import { extraDays } from "@/lib/dealsUpdateCore";

const inr = (n) => (n == null ? "" : `₹${Number(n).toLocaleString("en-IN")}`);
const fill = (text, vars) => Object.entries(vars).reduce((t, [k, v]) => t.replaceAll(`{${k}}`, v), text);
const DAY_MS = 86_400_000;
const str = (v) => (v == null ? "" : String(v));

/** The day after a day key. */
const nextDay = (key) => new Date(Date.parse(`${key}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);

/**
 * "Update" on one product: change the prices and the last day. The name and photo stay, so likes, shares and clicks stay.
 * The product type (category) can be changed too: it decides who is told about the product in the daily notifications.
 * `onSave({ oldPrice, newPrice, percent, endsOn, category })` resolves to an error text, or null when it worked.
 */
export default function ProductUpdate({ d, w, lang, ended, minEnds, maxEnds, price, categories = DEAL_CATEGORIES, onSave, onClose }) {
  const today = minEnds;
  const currentEnd = istToday(new Date(d.endsAt));
  // A product that ends today carries on tomorrow; an ended one is put back for today (a longer run is one tap away).
  const startEnd = ended ? today : currentEnd <= today && nextDay(today) <= maxEnds ? nextDay(today) : currentEnd;
  // A run that is already longer than today's limit (the limit was lowered) may stay as it is, so prices can still be changed.
  const lastAllowed = !ended && currentEnd > maxEnds ? currentEnd : maxEnds;
  const [f, setF] = useState({ oldPrice: str(d.oldPrice), newPrice: str(d.newPrice), percent: d.oldPrice == null ? str(d.percent) : "", endsOn: startEnd, category: d.category || "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const set = (k) => (e) => setF((v) => typedPriceBox(v, k, e.target.value));

  const calc = workOutPrices(f);
  const calcOk = calc.error ? null : calc;
  const msg = calc.error ? w[`dlE_${calc.code}`] || calc.error : null;
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(f.endsOn) && f.endsOn >= today && f.endsOn <= lastAllowed;
  const days = dateOk ? extraDays({ live: !ended, currentEnd, endsOn: f.endsOn, today }) : 0;
  const workedOut = (k) => (calcOk && str(f[k]).trim() === "" && calcOk[k] != null ? String(calcOk[k]) : null);

  async function submit(e) {
    e.preventDefault();
    if (!calcOk || !dateOk) return setErr(msg || w.dlUpDate);
    setBusy(true);
    setErr(null);
    const out = await onSave({ oldPrice: f.oldPrice, newPrice: f.newPrice, percent: f.percent, endsOn: f.endsOn, category: f.category });
    setBusy(false);
    if (out) setErr(out);
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl bg-stone-50 p-3 ring-1 ring-stone-200" data-testid="update-panel" aria-label={`${w.dlUpdate}: ${d.name}`}>
      <p className="text-sm font-bold">{ended ? w.dlUpPutBackTitle : w.dlUpTitle}</p>
      <div className="grid grid-cols-3 gap-2">
        <label className="block text-xs font-medium">
          {w.dlOld}
          <input className={`${inputClass} mt-1`} inputMode="decimal" value={f.oldPrice} onChange={set("oldPrice")} placeholder={workedOut("oldPrice") || "1000"} data-testid="up-old" />
        </label>
        <label className="block text-xs font-medium">
          {w.dlNew}
          <input className={`${inputClass} mt-1`} inputMode="decimal" value={f.newPrice} onChange={set("newPrice")} placeholder={workedOut("newPrice") || "700"} data-testid="up-new" />
        </label>
        <label className="block text-xs font-medium">
          {w.dlPct}
          <input className={`${inputClass} mt-1`} inputMode="numeric" value={f.percent} onChange={set("percent")} placeholder={workedOut("percent") || "30"} data-testid="up-pct" />
        </label>
      </div>
      {calcOk && (
        <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm ring-1 ring-emerald-200" data-testid="up-preview" aria-live="polite">
          {calcOk.newPrice != null && <b className="text-lg">{inr(calcOk.newPrice)}</b>} {calcOk.oldPrice != null && <s className="text-muted">{inr(calcOk.oldPrice)}</s>}{" "}
          {calcOk.percent != null && <span className="font-semibold text-emerald-700">{fill(w.dlOff, { n: calcOk.percent })}</span>}
        </p>
      )}
      {msg && <p role="alert" className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">{msg}</p>}
      <label className="block text-xs font-medium">
        {w.dlUntil}
        <input type="date" className={`${inputClass} mt-1`} value={f.endsOn} min={today} max={lastAllowed} onChange={set("endsOn")} required data-testid="up-ends" />
      </label>
      <div>
        <p className="text-xs font-medium">{w.dlCategory}</p>
        <div className="mt-1 flex flex-wrap gap-1.5" role="group" aria-label={w.dlCategory}>
          {categories.map((c) => (
            <button key={c.id} type="button" aria-pressed={f.category === c.id} onClick={() => setF((v) => ({ ...v, category: v.category === c.id ? "" : c.id }))} className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${f.category === c.id ? "bg-ink text-white ring-ink" : "bg-white text-stone-700 ring-stone-300"}`} data-testid={`up-cat-${c.id}`}>
              {c.emoji} {c[lang] || c.en}
            </button>
          ))}
        </div>
        <p className={`mt-1 text-[11px] ${f.category === "vegetables" || f.category === "food" ? "font-medium text-emerald-800" : "text-muted"}`}>{f.category === "vegetables" || f.category === "food" ? w.dlCatOn : w.dlCatHint}</p>
      </div>
      {price > 0 && days > 0 && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900" data-testid="up-cost">
          {fill(w.dlUpCost, { d: days, p: fmtRs(Math.round(price * 100)), a: fmtRs(Math.round(price * 100) * days) })}
        </p>
      )}
      {err && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800" data-testid="up-error">{err}</p>}
      <div className="flex gap-2">
        <button disabled={busy || !calcOk || !dateOk} className="flex-1 rounded-xl bg-ink py-2.5 text-sm font-bold text-white disabled:opacity-60" data-testid="up-save">
          {busy ? w.dlUpSaving : w.dlUpSave}
        </button>
        <button type="button" onClick={onClose} disabled={busy} className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-semibold">
          {w.cancel}
        </button>
      </div>
    </form>
  );
}

