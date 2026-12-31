"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnSecondary, smallInputClass } from "@/components/ui";
import { fmtRs } from "@/lib/dealsBillingCore";
import { dayText } from "@/lib/feeMessage";

const small = `${btnSecondary} !px-3 !py-1.5 !text-xs`;

/** "Remove" next to a payment that was marked by mistake. */
export function RemovePayment({ id, name, amount, kind }) {
  const router = useRouter();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  async function remove() {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(`/api/admin/deals/payments/${id}`, { method: "DELETE" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t remove it");
      setMsg(kind !== "month" ? "Removed." : json.due ? `Removed. The due date is ${dayText(json.due)} again.` : "Removed. The due date was changed since, so it stays as it is.");
      router.refresh();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
      setAsk(false);
    }
  }
  if (msg) return <span role="status" className="text-xs text-muted">{msg}</span>;
  if (!ask)
    return (
      <>
        <button type="button" onClick={() => setAsk(true)} className="text-xs text-stone-600 underline">Remove</button>
        {err && <span role="alert" className="w-full text-xs text-red-800">{err}</span>}
      </>
    );
  return (
    <span className="flex w-full flex-wrap items-center gap-2 text-xs">
      <span>Remove {fmtRs(Math.round(amount * 100))} of {name}, marked by mistake?</span>
      <button type="button" disabled={busy} onClick={remove} className="rounded-lg bg-red-700 px-3 py-1.5 font-semibold text-white disabled:opacity-60">{busy ? "…" : "Yes, remove"}</button>
      <button type="button" disabled={busy} onClick={() => setAsk(false)} className={small}>Cancel</button>
    </span>
  );
}

/** How many months a shop had paid before the app kept payments. */
export function PaidBefore({ id, name, months }) {
  const router = useRouter();
  const [value, setValue] = useState(String(months || ""));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/deals/shops/${id}/paid-before`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ months: value }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setValue(String(json.months || ""));
      setMsg({ ok: true, text: "Saved" });
      router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={save} className="flex flex-wrap items-center gap-2">
      <input type="number" min="0" max="120" step="1" value={value} placeholder="0" onChange={(e) => setValue(e.target.value)} className={`${smallInputClass} !w-20 !py-1.5`} aria-label={`Months ${name} paid before`} />
      <button disabled={busy || value === String(months || "")} className={small}>{busy ? "…" : "Save"}</button>
      {msg && <span role={msg.ok ? "status" : "alert"} className={`text-xs ${msg.ok ? "text-emerald-800" : "text-red-800"}`}>{msg.text}</span>}
    </form>
  );
}
