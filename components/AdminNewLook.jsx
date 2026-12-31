"use client";

import { useState } from "react";
import { card } from "@/components/ui";

const ROWS = [
  { key: "lookCustomer", title: "Customer app", who: "Customers", now: "An app that is already open changes when the customer comes back to it, refreshes, or opens a shop." },
  { key: "lookLari", title: "Lari owner app", who: "Lari owners", now: "An owner sees it the next time they open or refresh the page." },
];

/** Admin → Deals: the old or the new screens, one switch for the customer app and one for the lari owner app. Only the look changes. */
export default function AdminNewLook({ initial }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);

  async function flip({ key, title, now }) {
    setBusy(key);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/deals/options", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, on: !on[key] }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save. Please try again.");
      setOn({ lookCustomer: json.opts.lookCustomer, lookLari: json.opts.lookLari });
      setMsg({ ok: true, text: `${title}: the ${json.opts[key] ? "new look is on" : "old look is back"}. ${now}` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof TypeError ? "No internet. Please try again." : e.message });
    } finally {
      setBusy("");
    }
  }

  return (
    <section className={`${card} space-y-3`} data-testid="new-look">
      <h2 className="text-base font-bold">New look</h2>
      <div className="divide-y divide-stone-200 rounded-xl ring-1 ring-stone-200">
        {ROWS.map((r) => (
          <div key={r.key} className="flex items-center justify-between gap-4 px-4 py-3">
            <div className="min-w-0">
              <h3 className="font-semibold">{r.title}</h3>
              <p className="text-sm text-stone-600">{on[r.key] ? `On: ${r.who.toLowerCase()} see the new screens.` : `Off: ${r.who.toLowerCase()} see the old screens.`}</p>
            </div>
            <button type="button" role="switch" aria-checked={on[r.key]} aria-label={`New look: ${r.title}`} onClick={() => flip(r)} disabled={Boolean(busy)} data-testid={`switch-${r.key}`} className={`relative h-8 w-14 shrink-0 rounded-full transition disabled:opacity-60 ${on[r.key] ? "bg-emerald-700" : "bg-stone-300"}`}>
              <span className={`absolute top-1 left-1 size-6 rounded-full bg-white shadow transition ${on[r.key] ? "translate-x-6" : ""}`} />
            </button>
          </div>
        ))}
      </div>
      <p className="text-sm text-stone-600">Each switch works on its own and changes only how the screens look. Products, prices, counts and payments stay the same, and you can switch back at any time. A full shop owner’s dashboard does not change.</p>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </section>
  );
}
