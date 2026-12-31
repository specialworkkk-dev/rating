"use client";

import { useState } from "react";
import { card } from "@/components/ui";

/** Admin → Deals: one switch between the old and the new screens of the customer app and the lari owner app. Only the look changes. */
export default function AdminNewLook({ initial }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function flip() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/deals/options", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: "newLook", on: !on }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save. Please try again.");
      setOn(json.opts.newLook);
      setMsg({ ok: true, text: json.opts.newLook ? "The new look is on. Customers and lari owners see it the next time they open or refresh the app." : "The old look is back. Customers and lari owners see it the next time they open or refresh the app." });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof TypeError ? "No internet. Please try again." : e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${card} space-y-3`} data-testid="new-look">
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-bold">New look</h2>
          <p className="text-sm text-stone-600">{on ? "On: customers and lari owners see the new screens." : "Off: customers and lari owners see the old screens."}</p>
        </div>
        <button type="button" role="switch" aria-checked={on} aria-label="New look for customers and lari owners" onClick={flip} disabled={busy} data-testid="new-look-switch" className={`relative h-8 w-14 shrink-0 rounded-full transition disabled:opacity-60 ${on ? "bg-emerald-700" : "bg-stone-300"}`}>
          <span className={`absolute top-1 left-1 size-6 rounded-full bg-white shadow transition ${on ? "translate-x-6" : ""}`} />
        </button>
      </div>
      <p className="text-sm text-stone-600">Changes only how the Nearby Deals app and the lari owner’s password-link pages look. Products, prices, counts and payments stay the same, and you can switch back at any time. A full shop owner’s dashboard does not change.</p>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </section>
  );
}
