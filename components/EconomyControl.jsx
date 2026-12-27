"use client";

import { useState } from "react";
import { ECO_ON_PERCENT } from "@/lib/economyCore";

/** Economy mode: when the month's hosting allowance is nearly used up, the Nearby Deals app asks the server less often (rating pages are never touched). */
export default function EconomyControl({ initial }) {
  const [eco, setEco] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function change(patch) {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/admin/services/economy", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setEco(json);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  const state = eco.on ? (eco.why === "manual" ? "ON: you switched it on" : `ON: ${eco.percent}% of the month is used`) : "OFF";
  return (
    <div className={`rounded-xl p-4 text-sm ring-1 ${eco.on ? "bg-amber-50 ring-amber-200" : "bg-white ring-stone-200"}`} data-testid="economy-control">
      <h3 className="font-semibold">Economy mode for Nearby Deals: <span data-testid="economy-state">{state}</span></h3>
      <p className="mt-1 text-stone-700">
        Used so far this month (an estimate from the visits the app counts, refreshed every hour): <b data-testid="economy-percent">{eco.percent}%</b>. When it is on, customers’ phones remember the shop list longer and ask the server less often, so the allowance lasts to the end of the month. Rating pages, ratings and notifications are not changed. It can take about a minute to reach everyone.
      </p>
      <div className="mt-3 space-y-2">
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5" checked={eco.auto} disabled={busy} onChange={(e) => change({ auto: e.target.checked })} data-testid="economy-auto" />
          <span>Turn it on by itself when {ECO_ON_PERCENT}% of the month’s allowance is used (it goes off again by itself next month). Checked every hour by the usage-alert job.</span>
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5" checked={eco.manual} disabled={busy} onChange={(e) => change({ manual: e.target.checked })} data-testid="economy-manual" />
          <span>Turn it on now (until you switch it off).</span>
        </label>
      </div>
      {err && <p role="alert" className="mt-2 text-xs text-red-800">{err}</p>}
    </div>
  );
}
