"use client";

import { useState } from "react";
import { btnSecondary, smallInputClass } from "@/components/ui";
import { addDays, addMonthToKey, cleanDealsFee, fmtRs } from "@/lib/dealsBillingCore";
import { payPeriod } from "@/lib/feeCore";
import { dayText } from "@/lib/feeMessage";

const rs = (n) => fmtRs(Math.round(n * 100));
const year = (k) => (k ? `${dayText(k)} ${k.slice(0, 4)}` : "");

/**
 * "Has the shop paid?" on Billing, Overdue and Payments. As it is, the payment is for one month. Optional: the admin sets the first and the last
 * day it is for, and what was paid. `d` is one entry of feeDesk (lib/feeDesk.js).
 */
export default function MarkPaid({ d, onPaid, onCancel }) {
  const [own, setOwn] = useState(false);
  const [from, setFrom] = useState(d.payFrom);
  const [to, setTo] = useState(addDays(addMonthToKey(d.payFrom), -1));
  const [amount, setAmount] = useState(null); // null: not typed, the app works it out
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const p = payPeriod({ fee: d.fee, due: d.due, start: d.payFrom, today: d.today, ...(own ? { from, to } : {}) });
  const paid = own ? (amount ?? (p.error ? "" : String(p.amount))) : d.fee;

  async function save(e) {
    e.preventDefault();
    if (p.error) return setErr(p.error);
    if (own && !cleanDealsFee(paid)) return setErr("Type the amount paid in rupees, 1 or more.");
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(`/api/admin/deals/shops/${d.shopId}/fee/paid`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ due: d.due, fee: d.fee, ...(own ? { from, to, amount: paid } : {}) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      onPaid(json);
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  }

  const field = `${smallInputClass} mt-1 block !w-full`;
  return (
    <form onSubmit={save} noValidate className="w-full space-y-3 rounded-xl bg-stone-50 p-3 text-sm ring-1 ring-stone-200" data-testid="paid-box">
      {!own && <p>{d.name} paid {rs(d.fee)}?</p>}
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={own} onChange={(e) => { setOwn(e.target.checked); setErr(""); }} className="size-4" data-testid="own-dates" />
        <span>Set the dates myself <span className="text-muted">(optional)</span></span>
      </label>
      {own && (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs font-medium">From<input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setErr(""); }} className={field} data-testid="paid-from" /></label>
          <label className="text-xs font-medium">To (last day paid)<input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setErr(""); }} className={field} data-testid="paid-to" /></label>
          <label className="text-xs font-medium">Amount paid (₹)<input type="text" inputMode="decimal" value={paid} onChange={(e) => { setAmount(e.target.value); setErr(""); }} className={field} data-testid="paid-amount" /></label>
        </div>
      )}
      {p.error ? (
        !err && <p className="text-xs text-amber-800">{p.error}</p>
      ) : (
        <div className="space-y-1" data-testid="paid-says">
          <p>For {year(p.from)} to {year(addDays(p.to, -1))}. The next payment will be due on <b>{year(p.to)}</b>.</p>
          {!own && d.payFrom !== d.due && <p className="text-xs text-muted">The shop was hidden after its due date, so the month starts today.</p>}
          {own && p.from > d.due && <p className="text-xs text-amber-800">{year(d.due)} to {year(addDays(p.from, -1))} is not paid and will not be asked for.</p>}
          {own && p.from < d.due && <p className="text-xs text-amber-800">The days before {year(d.due)} were already paid or free.</p>}
          {p.to < d.today && <p className="text-xs font-semibold text-red-700">That day has passed, so the shop will still be late after this payment.</p>}
        </div>
      )}
      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{err}</p>}
      <span className="flex flex-wrap gap-2">
        <button disabled={busy} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">{busy ? "…" : "Yes, paid"}</button>
        <button type="button" disabled={busy} onClick={onCancel} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>Cancel</button>
      </span>
    </form>
  );
}
