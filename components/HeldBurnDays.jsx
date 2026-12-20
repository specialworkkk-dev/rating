"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnPrimary, btnSecondary } from "./ui";

/** Admin: burn days held as unusually big. The admin approves (optionally for fewer ratings) or skips each one. */
export default function HeldBurnDays({ days, canBurn, real, perRating, maxPerDay }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState({});
  const [counts, setCounts] = useState({});
  const [notice, setNotice] = useState(""); // kept apart from the rows: an approved day leaves the list, its message must not

  async function act(d, action) {
    const n = counts[d._id] === undefined || counts[d._id] === "" ? undefined : Number(counts[d._id]);
    if (action === "approve" && n !== undefined && (!Number.isInteger(n) || n < 0 || n > d.ratings)) {
      return setMsg((m) => ({ ...m, [d._id]: `Enter a whole number from 0 to ${d.ratings}, or leave it empty.` }));
    }
    const tokens = Math.min((n ?? d.ratings) * perRating, maxPerDay);
    const ask =
      action === "approve"
        ? `Burn ${d._id} now for ${(n ?? d.ratings).toLocaleString("en-IN")} ratings (${tokens.toLocaleString("en-IN")} RBT)?${real ? " This sends a real transaction." : ""}`
        : `Skip ${d._id} for good? Nothing will be burned for that day, and it can't be undone.`;
    if (!window.confirm(ask)) return;
    setBusy(d._id + action);
    setMsg((m) => ({ ...m, [d._id]: "" }));
    setNotice("");
    const res = await fetch("/api/admin/token/burn", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ day: d._id, action: action === "approve" ? "approve" : "skip_held", ratings: action === "approve" ? n : undefined }),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy("");
    if (!res?.ok) setMsg((m) => ({ ...m, [d._id]: json?.error || "Couldn’t do that" }));
    else if (json.status === "confirmed" || json.status === "skipped") router.refresh();
    else setNotice(`Day ${d._id}: ${json.problems?.length ? json.problems.join(" · ") : `${json.status}${json.error ? `: ${json.error}` : ""}`}`);
    if (res?.ok && json.status !== "confirmed" && json.status !== "skipped") router.refresh();
  }

  if (!days?.length && !notice) return null;
  return (
    <section className="space-y-3 rounded-2xl bg-red-50 p-4 text-sm text-red-950 ring-1 ring-red-200">
      <div>
        <p className="font-semibold">
          {days?.length ? `${days.length} burn day${days.length === 1 ? " is" : "s are"} waiting for your OK` : "Result"}
        </p>
        <p className="text-xs">
          These days had far more ratings than usual, so nothing is burned until you decide. If the ratings look real (for example a big launch day), approve. If you suspect fake ratings, skip the day, or approve for a lower number you trust.
        </p>
      </div>
      {notice && <p className="rounded-lg bg-white/70 p-2 text-xs font-medium text-red-800">{notice}</p>}
      <ul className="divide-y divide-red-200">
        {(days || []).map((d) => (
          <li key={d._id} className="space-y-2 py-3">
            <p className="font-medium tabular-nums">
              Day {d._id}: {d.ratings.toLocaleString("en-IN")} counted ratings → {d.tokens.toLocaleString("en-IN")} RBT
              {d.rawRatings != null && d.rawRatings !== d.ratings ? <span className="font-normal text-xs"> ({d.rawRatings.toLocaleString("en-IN")} ratings in total before the limits)</span> : null}
            </p>
            {d.note && <p className="text-xs">{d.note}</p>}
            <div className="flex flex-wrap items-end gap-2">
              <label className="block">
                <span className="text-xs">Burn for only this many ratings (optional)</span>
                <input
                  type="number"
                  min="0"
                  max={d.ratings}
                  value={counts[d._id] ?? ""}
                  onChange={(e) => setCounts((c) => ({ ...c, [d._id]: e.target.value }))}
                  className="mt-1 block w-36 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm"
                  placeholder={String(d.ratings)}
                />
              </label>
              <button type="button" className={btnPrimary} disabled={!!busy || !canBurn} onClick={() => act(d, "approve")}>
                {busy === d._id + "approve" ? "Burning…" : "Approve and burn"}
              </button>
              <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => act(d, "skip")}>
                {busy === d._id + "skip" ? "Skipping…" : "Skip this day"}
              </button>
            </div>
            {msg[d._id] && <p className="text-xs text-red-800">{msg[d._id]}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}
