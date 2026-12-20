"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnPrimary, btnSecondary } from "./ui";

const nf = new Intl.NumberFormat("en-IN");

/** Admin → Coin → Milestones: goals the scan total has passed that wait for your OK before the page announces them. */
export default function MilestoneApprovals({ pending, context, autoPublish }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  async function post(body) {
    setBusy(JSON.stringify(body));
    setError("");
    const res = await fetch("/api/admin/coin/milestones/decision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy("");
    if (!res?.ok) return setError(json?.error || "Couldn’t do that");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {pending.length > 0 && (
        <div className="space-y-3 rounded-xl bg-red-50 p-4 text-sm text-red-950 ring-1 ring-red-200">
          <p className="font-semibold">
            {pending.length} milestone{pending.length === 1 ? " is" : "s are"} waiting for your OK
          </p>
          <p className="text-xs">
            The scan total passed {pending.length === 1 ? "this goal" : "these goals"}, but nothing is public yet. Look at the numbers below: if the jump looks real, approve; if it looks like fake scans, dismiss the goal.
          </p>
          <p className="rounded-lg bg-white/70 p-2 text-xs">
            Scans today <b>{nf.format(context.today)}</b> · yesterday <b>{nf.format(context.yesterday)}</b> · a usual day <b>{nf.format(context.usual)}</b>
            {context.top ? (
              <>
                {" "}
                · biggest shop in the last 2 days: <b>{context.top.name}</b> ({context.top.share}% of all scans)
              </>
            ) : null}
          </p>
          <ul className="divide-y divide-red-200">
            {pending.map((m) => (
              <li key={m._id} className="flex flex-wrap items-center gap-2 py-2">
                <span className="min-w-0 flex-1">
                  <b>{nf.format(m.scans)} scans</b>: {m.title}
                  {m.bonusRbt ? <span className="text-xs"> · bonus burn {nf.format(m.bonusRbt)} RBT</span> : null}
                </span>
                <button type="button" className={btnPrimary} disabled={!!busy} onClick={() => window.confirm(`Announce “${m.title}” on the coin page now? Everyone will see it.`) && post({ action: "approve", id: m._id })}>
                  {busy.includes(m._id) && busy.includes("approve") ? "Announcing…" : "Approve and announce"}
                </button>
                <button type="button" className={btnSecondary} disabled={!!busy} onClick={() => window.confirm("Remove this goal? You can add a new one later.") && post({ action: "dismiss", id: m._id })}>
                  Dismiss
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={autoPublish}
          disabled={!!busy}
          onChange={(e) => {
            if (e.target.checked && !window.confirm("Announce milestones automatically, without asking you first? A burst of fake scans could then create a public announcement.")) return;
            post({ action: "auto", on: e.target.checked });
          }}
        />
        <span>
          Announce automatically (skip my approval)
          <span className="block text-xs text-muted">Recommended off: by default a reached milestone waits here for your OK, so fake scans can’t create public news.</span>
        </span>
      </label>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
