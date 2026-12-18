"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmtFull } from "@/lib/format";
import CopyButton from "./CopyButton";
import { btnPrimary, smallInputClass } from "./ui";

/** Admin → Coin: switch, Telegram link, coin-site address. Saved and checked on the server. */
export default function CoinSettingsForm({ settings, apiUrl }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [telegramUrl, setTelegramUrl] = useState(settings.telegramUrl);
  const [origin, setOrigin] = useState(settings.origin);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSaved(false);
    const res = await fetch("/api/admin/coin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled, telegramUrl, origin }),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setError(json?.error || "Couldn’t save");
    setSaved(true);
    router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">Coin page on</p>
          <p className="text-sm text-muted">
            {enabled
              ? "The public API answers and the coin site can collect Join / Not now."
              : "Off: the public API says “not enabled”, and Join / Not now are refused."}
          </p>
          {settings.changedAt && (
            <p className="mt-0.5 text-xs text-muted">
              Last saved {fmtFull(settings.changedAt)}
              {settings.changedBy ? ` by ${settings.changedBy}` : ""}
            </p>
          )}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Coin page on or off"
          onClick={() => setEnabled((v) => !v)}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${enabled ? "bg-emerald-600" : "bg-stone-300"}`}
        >
          <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${enabled ? "translate-x-6" : "translate-x-1"}`} />
        </button>
      </div>

      <label className="block">
        <span className="text-xs font-medium">Telegram link</span>
        <input
          className={`${smallInputClass} mt-1`}
          value={telegramUrl}
          onChange={(e) => setTelegramUrl(e.target.value)}
          placeholder="https://t.me/your_group"
          inputMode="url"
          autoComplete="off"
        />
      </label>
      <label className="block">
        <span className="text-xs font-medium">Coin site address (where the page is hosted)</span>
        <input
          className={`${smallInputClass} mt-1`}
          value={origin}
          onChange={(e) => setOrigin(e.target.value)}
          placeholder="https://rbt.example.com"
          inputMode="url"
          autoComplete="off"
        />
        <span className="text-xs text-muted">Only this address may call the API from a browser.</span>
      </label>

      {error && <p className="text-sm text-red-700">{error}</p>}
      {saved && !error && <p className="text-sm text-emerald-700">Saved.</p>}
      <button type="submit" disabled={busy} className={btnPrimary}>
        {busy ? "Saving…" : "Save"}
      </button>

      <div className="rounded-xl bg-stone-50 p-3 text-sm">
        <p className="text-xs text-muted">Put this in the coin site’s <code>app.js</code> as <code>API</code>:</p>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <code className="break-all">{apiUrl}</code>
          <CopyButton text={apiUrl} label="Copy" />
        </div>
        <p className="mt-1 break-all text-xs text-muted">
          Live data: <code>{apiUrl}/api/public/coin</code>
        </p>
      </div>
    </form>
  );
}
