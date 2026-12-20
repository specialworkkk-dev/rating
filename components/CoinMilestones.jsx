"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CELEBRATIONS, MESSAGE_MAX, TITLE_MAX } from "@/lib/coinCelebrations";
import { fmtFull } from "@/lib/format";
import { stripScheme, withHttps } from "@/lib/urlInput";
import UrlInput from "./UrlInput";
import { btnPrimary, btnSecondary, smallInputClass } from "./ui";

const MAX = 12;
const nf = new Intl.NumberFormat("en-IN");
const digits = (v) => String(v ?? "").replace(/[^\d]/g, "");
const blank = () => ({ key: `n${Math.random().toString(36).slice(2, 8)}`, id: null, scans: "", title: "", message: "", kind: "fireworks", bonusRbt: "", txUrl: "", reachedAt: null });

/** Admin → Coin: whole-app milestones. The scan total only decides WHEN a celebration plays; the bonus is a fixed number you type. */
export default function CoinMilestones({ on: initialOn, milestones, total, coinOn }) {
  const router = useRouter();
  const [on, setOn] = useState(initialOn);
  const toRows = (list) =>
    list.map((m) => ({ key: m._id, id: m._id, scans: String(m.scans), title: m.title, message: m.message, kind: m.kind, bonusRbt: m.bonusRbt ? String(m.bonusRbt) : "", txUrl: stripScheme(m.txUrl), reachedAt: m.reachedAt }));
  const [rows, setRows] = useState(() => toRows(milestones));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const set = (key, patch) => {
    setSaved(false);
    setRows((r) => r.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  };
  const next = [...rows].filter((r) => !r.reachedAt && Number(r.scans) > 0).sort((a, b) => Number(a.scans) - Number(b.scans))[0];

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSaved(false);
    const res = await fetch("/api/admin/coin/milestones", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        on,
        milestones: rows.map((r) => ({ id: r.id, scans: Number(r.scans), title: r.title, message: r.message, kind: r.kind, bonusRbt: r.bonusRbt === "" ? 0 : Number(r.bonusRbt), txUrl: r.txUrl ? withHttps(r.txUrl) : "" })),
      }),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setError(json?.error || "Couldn’t save");
    // Take the saved list back (with the ids and "reached" marks the server gave it), so a second save is never treated as a new goal.
    if (Array.isArray(json.milestones)) setRows(toRows(json.milestones));
    setOn(Boolean(json.milestonesOn));
    setSaved(true);
    router.refresh();
  }

  function remove(r) {
    const ask = r.reachedAt ? "This milestone already happened. Remove it from the page anyway?" : "Remove this milestone?";
    if (window.confirm(ask)) setRows((x) => x.filter((y) => y.key !== r.key));
    setSaved(false);
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">Milestones on</p>
          <p className="text-sm text-muted">
            {on
              ? "The coin page shows the goals and plays the celebration once, the moment the total is passed."
              : "Off: nothing about milestones shows on the coin page, and nothing is announced."}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Milestones on or off"
          onClick={() => {
            setOn((v) => !v);
            setSaved(false);
          }}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${on ? "bg-emerald-600" : "bg-stone-300"}`}
        >
          <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-6" : "translate-x-1"}`} />
        </button>
      </div>

      <div className="rounded-xl bg-stone-50 p-3 text-sm">
        <p>
          Scans so far, all shops together: <b className="tabular-nums">{nf.format(total)}</b>
          {next && <span className="text-muted"> · next goal {nf.format(Number(next.scans))} ({nf.format(Math.max(0, Number(next.scans) - total))} to go)</span>}
        </p>
        <p className="mt-1 text-xs text-muted">
          Counted from customer scans only (your own and owners’ visits are not counted). It is a simple count, so treat it as a celebration trigger, not as proof. The bonus burn is a
          fixed number you type: it never grows with scans, and nothing here sends tokens. You burn the bonus yourself, then paste the transaction link so everyone can verify it.
        </p>
      </div>

      <ul className="space-y-3">
        {rows.map((r, i) => (
          <li key={r.key} className="space-y-2 rounded-xl border border-stone-200 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold">Goal {i + 1}</span>
              {r.reachedAt ? (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">✓ Reached {fmtFull(r.reachedAt)}</span>
              ) : (
                <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-semibold text-stone-600">Waiting</span>
              )}
              <button type="button" className="ml-auto text-sm text-red-700 underline" onClick={() => remove(r)}>
                Remove
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-xs font-medium">Total scans needed</span>
                <input className={`${smallInputClass} mt-1`} inputMode="numeric" value={r.scans} disabled={Boolean(r.reachedAt)} onChange={(e) => set(r.key, { scans: digits(e.target.value) })} placeholder="100000" />
                {r.scans && <span className="text-xs text-muted">{nf.format(Number(r.scans))}</span>}
              </label>
              <label className="block">
                <span className="text-xs font-medium">Bonus burn announced (RBT, fixed; 0 or empty = none)</span>
                <input className={`${smallInputClass} mt-1`} inputMode="numeric" value={r.bonusRbt} onChange={(e) => set(r.key, { bonusRbt: digits(e.target.value) })} placeholder="50000" />
                {r.bonusRbt && <span className="text-xs text-muted">{nf.format(Number(r.bonusRbt))} RBT</span>}
              </label>
              <label className="block">
                <span className="text-xs font-medium">Title (big)</span>
                <input className={`${smallInputClass} mt-1`} value={r.title} maxLength={TITLE_MAX} onChange={(e) => set(r.key, { title: e.target.value })} placeholder="1 lakh scans!" />
              </label>
              <label className="block">
                <span className="text-xs font-medium">Message (small, optional)</span>
                <input className={`${smallInputClass} mt-1`} value={r.message} maxLength={MESSAGE_MAX} onChange={(e) => set(r.key, { message: e.target.value })} placeholder="Thank you for every scan" />
              </label>
              <label className="block">
                <span className="text-xs font-medium">Celebration</span>
                <select className={`${smallInputClass} mt-1`} value={r.kind} onChange={(e) => set(r.key, { kind: e.target.value })}>
                  {CELEBRATIONS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.emoji} {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium">Proof of the bonus burn (transaction link, add after you burn)</span>
                <UrlInput value={r.txUrl} onChange={(v) => set(r.key, { txUrl: v })} placeholder="bscscan.com/tx/0x…" label="Transaction link" />
              </label>
            </div>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={btnSecondary} disabled={rows.length >= MAX} onClick={() => setRows((r) => [...r, blank()])}>
          + Add a milestone
        </button>
        <button type="submit" disabled={busy} className={btnPrimary}>
          {busy ? "Saving…" : "Save milestones"}
        </button>
        {error && <span className="text-sm text-red-700">{error}</span>}
        {saved && !error && <span className="text-sm text-emerald-700">Saved.</span>}
      </div>
      {on && !coinOn && <p className="text-sm text-amber-800">The coin page itself is off (Settings, below), so nothing shows or plays yet.</p>}
      <p className="text-xs text-muted">Plain words only. Don’t promise any price, profit or return. A goal can’t be moved once it has been reached.</p>
    </form>
  );
}
