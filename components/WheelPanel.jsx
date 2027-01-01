"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnPrimary, btnSecondary, card, smallInputClass } from "./ui";
import CopyButton from "./CopyButton";
import { WheelPreview } from "./WheelCard";
import { tr } from "@/lib/ownerLang";

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** Owner: check a customer's prize code, and see / stop the Spin & Win offers. */
export default function WheelPanel({ wheels, shopName = "Your shop", wheelUrl = "", lang = "en" }) {
  const t = tr(lang);
  const router = useRouter();
  const [code, setCode] = useState("");
  const [found, setFound] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [seeing, setSeeing] = useState(null); // the wheel being previewed

  async function lookup(mark) {
    setBusy(true);
    setError("");
    const res = await fetch("/api/dashboard/wheel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code, mark }) }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) {
      setFound(null);
      return setError(json?.error || "Couldn’t check. Please try again.");
    }
    setFound(json);
    if (mark) router.refresh();
  }

  async function toggle(id, enabled) {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/dashboard/wheel/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled }) }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError("Couldn’t change the wheel. Please check your internet and try again.");
    router.refresh();
  }

  const badge = { valid: ["✓ Valid", "bg-emerald-50 text-emerald-800 ring-emerald-200"], used: ["Already used", "bg-stone-100 text-stone-700 ring-stone-300"], expired: ["Expired", "bg-red-50 text-red-700 ring-red-200"] };

  return (
    <section className={`${card} space-y-5`}>
      <div>
        <h2 className="font-semibold">🎡 Spin &amp; Win</h2>
        <p className="text-sm text-muted">Check a customer’s prize code at the counter, and see how your wheels are doing.</p>
      </div>

      <div className="rounded-xl bg-amber-50 p-3 text-sm ring-1 ring-amber-200">
        <p className="font-semibold">{t.whereTitle}</p>
        <ul className="mt-1.5 space-y-1 text-stone-700">
          <li>{t.where1}</li>
          <li>{t.where2}</li>
          <li>{t.where3}</li>
        </ul>
        {wheelUrl && (
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-white px-3 py-2 ring-1 ring-amber-200">
            <span className="min-w-0 flex-1 truncate text-xs">{wheelUrl}</span>
            <CopyButton text={wheelUrl} label={t.wheelLink} />
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          lookup(false);
        }}
        className="space-y-3"
      >
        <label className="block text-sm font-medium" htmlFor="wheel-code">
          Customer’s prize code
        </label>
        <div className="flex gap-2">
          <input id="wheel-code" value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setFound(null); }} placeholder="SW-AB12CD" maxLength={12} autoCapitalize="characters" className={`${smallInputClass} font-mono tracking-wider`} />
          <button type="submit" disabled={busy || code.trim().length < 6} className={btnPrimary}>
            Check
          </button>
        </div>
        {error && (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        )}
        {found && (
          <div className="rounded-xl bg-stone-50 p-4 ring-1 ring-stone-200">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${found.marked ? badge.valid[1] : badge[found.status][1]}`}>{found.marked ? "✓ Marked as used now" : badge[found.status][0]}</span>
              <span className="font-mono text-sm font-semibold">{found.code}</span>
            </div>
            <p className="mt-2 text-lg font-bold">{found.prize}</p>
            {found.offer && <p className="line-clamp-1 text-xs text-muted">{found.offer}</p>}
            <p className="mt-1 text-xs text-muted">
              {found.status === "used" ? `Used ${dateFmt.format(new Date(found.redeemedAt))}` : found.status === "expired" ? `Expired ${dateFmt.format(new Date(found.expiresAt))}` : `Valid till ${dateFmt.format(new Date(found.expiresAt))}`}
            </p>
            {found.status === "valid" && (
              <button type="button" onClick={() => lookup(true)} disabled={busy} className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
                Give the discount · mark as used
              </button>
            )}
          </div>
        )}
      </form>

      {wheels.length === 0 ? (
        <p className="text-sm text-muted">No wheels yet. When you write an offer, switch on “Add Spin &amp; Win to this offer”.</p>
      ) : (
        <ul className="divide-y divide-stone-100">
          {wheels.map((w) => {
            const live = w.enabled && !w.ended;
            return (
              <li key={w.id} className="space-y-2 py-4">
                <div className="flex items-start gap-3">
                  <p className="min-w-0 flex-1 text-sm font-semibold break-words">{w.text}</p>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${live ? "bg-emerald-50 text-emerald-800" : "bg-stone-100 text-stone-600"}`}>{w.ended ? "Offer ended" : w.enabled ? "Running" : "Stopped"}</span>
                </div>
                <p className="text-xs text-muted">
                  Sent {w.sentLabel} · {w.won} won{w.used == null ? "" : ` · ${w.used} used`} · valid {w.useDays} days
                </p>
                <ul className="flex flex-wrap gap-1.5">
                  {w.prizes.map((p, i) => (
                    <li key={i} className={`rounded-full px-2.5 py-1 text-xs ring-1 ${p.stock === 0 ? "bg-stone-100 text-stone-400 line-through ring-stone-200" : "bg-amber-50 text-amber-900 ring-amber-200"}`}>
                      {p.label} · {p.stock}/{p.total} left
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setSeeing(seeing === w.id ? null : w.id)} className={btnSecondary}>
                    {seeing === w.id ? "Hide the wheel" : "👁 See the wheel"}
                  </button>
                  {!w.ended && (
                    <button type="button" onClick={() => toggle(w.id, !w.enabled)} disabled={busy} className={btnSecondary}>
                      {w.enabled ? "Stop the wheel" : "Start the wheel again"}
                    </button>
                  )}
                </div>
                {seeing === w.id && <WheelPreview prizes={w.prizes.map((p) => ({ label: p.label, count: p.total }))} shopName={shopName} useDays={w.useDays} codeMode={w.codeMode} ownCode={w.ownCode} />}
                {w.codeMode !== "auto" && (
                  <p className="text-xs text-muted">{w.codeMode === "none" ? "No codes on this wheel: winners just show you their screen." : `Every winner shows the same code (${w.ownCode}), so use the counts above.`}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
