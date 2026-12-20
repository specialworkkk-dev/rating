"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnSecondary } from "./ui";

/** Admin: days older than the automatic window that were never burned. Each one is burned or skipped by hand. */
export default function MissedBurnDays({ days, truncated, windowDays, canBurn, real, perRating }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState({});

  async function act(day, action) {
    const ask =
      action === "burn"
        ? `Burn ${day} now?${real ? " This sends a real transaction." : ""} The amount is that day's ratings × ${perRating} RBT.`
        : `Skip ${day} for good? Nothing will be burned for that day, and it can't be undone.`;
    if (!window.confirm(ask)) return;
    setBusy(day + action);
    setMsg((m) => ({ ...m, [day]: "" }));
    const res = await fetch("/api/admin/token/burn", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ day, action }),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy("");
    if (!res?.ok) setMsg((m) => ({ ...m, [day]: json?.error || "Couldn’t do that" }));
    else if (json.status === "confirmed" || json.status === "skipped") router.refresh();
    else setMsg((m) => ({ ...m, [day]: json.problems?.length ? json.problems.join(" · ") : `${json.status}${json.error ? `: ${json.error}` : ""}` }));
  }

  if (!days?.length) return null;
  return (
    <section className="space-y-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200">
      <div>
        <p className="font-semibold">
          {days.length}{truncated ? "+" : ""} day{days.length === 1 ? " was" : "s were"} missed and {days.length === 1 ? "is" : "are"} outside the automatic window
        </p>
        <p className="text-xs">
          The nightly job only goes back {windowDays} days. Burn each one now (a late burn is the same amount) or skip it. Nothing happens until you choose.
          {truncated && " Even older days exist; they appear here as the list is worked through."}
        </p>
      </div>
      <ul className="divide-y divide-amber-200">
        {days.slice(0, 20).map((d) => (
          <li key={d} className="flex flex-wrap items-center gap-2 py-2">
            <span className="font-medium tabular-nums">Day {d} was missed</span>
            <span className="ml-auto flex gap-2">
              <button type="button" className={btnSecondary} disabled={!!busy || !canBurn} onClick={() => act(d, "burn")}>
                {busy === d + "burn" ? "Burning…" : "Burn this day now"}
              </button>
              <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => act(d, "skip")}>
                {busy === d + "skip" ? "Skipping…" : "Skip"}
              </button>
            </span>
            {msg[d] && <span className="w-full text-xs text-red-800">{msg[d]}</span>}
          </li>
        ))}
      </ul>
      {days.length > 20 && <p className="text-xs">Showing the oldest 20 of {days.length}.</p>}
    </section>
  );
}
