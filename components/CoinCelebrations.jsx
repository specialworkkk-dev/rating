"use client";

import { useState } from "react";
import { CELEBRATIONS, MESSAGE_MAX, TITLE_MAX } from "@/lib/coinCelebrations";
import { fmtFull } from "@/lib/format";
import { btnPrimary, btnSecondary, smallInputClass } from "./ui";

/** Admin → Coin: five celebrations. "Play" shows it on every open coin page; "Preview" shows it only to me. */
export default function CoinCelebrations({ enabled, origin, last }) {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const ready = Boolean(title.trim() || message.trim());

  function previewUrl(kind) {
    const q = new URLSearchParams({ demo: kind, t: title.trim(), m: message.trim() });
    return `${origin}/?${q.toString()}`;
  }

  async function play(c) {
    setError("");
    setNote("");
    if (!window.confirm(`Show “${c.label}” to everyone who has the coin page open right now?`)) return;
    setBusy(c.id);
    const res = await fetch("/api/admin/coin/celebrate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: c.id, title, message }),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy("");
    if (!res?.ok) return setError(json?.error || "Couldn’t play it");
    setNote(`Sent. “${c.label}” plays for everyone with the page open within about 15 seconds.`);
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-medium">Title (big)</span>
          <input className={`${smallInputClass} mt-1`} value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="1,00,000 RBT burned!" />
        </label>
        <label className="block">
          <span className="text-xs font-medium">Message (small)</span>
          <input className={`${smallInputClass} mt-1`} value={message} maxLength={MESSAGE_MAX} onChange={(e) => setMessage(e.target.value)} placeholder="Thank you for being here" />
          <span className="text-xs text-muted">{message.length}/{MESSAGE_MAX}</span>
        </label>
      </div>
      <p className="text-xs text-muted">Plain words only. Don’t promise any price, profit or return.</p>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {CELEBRATIONS.map((c) => (
          <div key={c.id} className="flex flex-col gap-2 rounded-xl bg-stone-50 p-3">
            <p className="text-3xl" aria-hidden="true">{c.emoji}</p>
            <p className="font-semibold">{c.label}</p>
            <p className="text-xs text-muted">{c.hint}</p>
            <div className="mt-auto flex flex-wrap gap-2 pt-1">
              {origin && ready ? (
                <a href={previewUrl(c.id)} target="_blank" rel="noreferrer" className={btnSecondary}>
                  Preview
                </a>
              ) : (
                <span className={`${btnSecondary} pointer-events-none opacity-50`} title="Add a title or message, and the coin site address">Preview</span>
              )}
              <button type="button" className={btnPrimary} disabled={!enabled || !ready || Boolean(busy)} onClick={() => play(c)}>
                {busy === c.id ? "Sending…" : "▶ Play for everyone"}
              </button>
            </div>
          </div>
        ))}
      </div>

      {!enabled && <p className="text-sm text-amber-800">The coin page is off. Switch it on in Settings (below) to play a celebration.</p>}
      {enabled && !ready && <p className="text-sm text-muted">Write a title or a message first. It shows on the celebration card.</p>}
      {error && <p className="text-sm text-red-700">{error}</p>}
      {note && !error && <p className="text-sm text-emerald-700">{note}</p>}
      {last?.at && (
        <p className="text-xs text-muted">
          Last played: {CELEBRATIONS.find((c) => c.id === last.kind)?.label || last.kind}, {fmtFull(last.at)}
          {last.title ? ` · “${last.title}”` : ""}
        </p>
      )}
    </div>
  );
}
