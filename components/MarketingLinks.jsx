"use client";

import { useState } from "react";
import { copyText } from "@/lib/bannerCaption";
import { card } from "./ui";

// The owner's links for Instagram / Facebook / WhatsApp, and how many people
// came through each one in the last 30 days.
const ROWS = [
  { source: "instagram", label: "Instagram bio", hint: "Put this in your Instagram profile’s link box." },
  { source: "facebook", label: "Facebook", hint: "Use it in Facebook posts, or as your Page’s website link." },
  { source: "whatsapp", label: "WhatsApp", hint: "Send it in chats, or put it in your WhatsApp Business profile." },
];

export default function MarketingLinks({ slug, stats }) {
  const [copied, setCopied] = useState("");
  const by = Object.fromEntries((stats || []).map((s) => [s.source, s]));

  async function copy(source) {
    const link = `${window.location.origin}/r/${slug}/offers?from=${source}`;
    const ok = await copyText(link);
    setCopied(ok ? source : "");
    if (ok) setTimeout(() => setCopied((c) => (c === source ? "" : c)), 2500);
  }

  return (
    <section className={`${card} space-y-3`}>
      <div>
        <h2 className="font-semibold">Your links for Instagram &amp; Facebook</h2>
        <p className="mt-1 text-sm text-muted">
          Customers who tap your link can follow you, get offers on WhatsApp, call you or get directions. We count how many came from each.
        </p>
      </div>
      <ul className="divide-y divide-stone-100">
        {ROWS.map((r) => {
          const s = by[r.source] || { visits: 0, signups: 0 };
          return (
            <li key={r.source} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{r.label}</p>
                <p className="text-xs text-muted">{r.hint}</p>
                <p className="mt-0.5 text-xs text-stone-600 tabular-nums">
                  Last 30 days: <b>{s.visits}</b> {s.visits === 1 ? "visit" : "visits"} · <b>{s.signups}</b> joined
                </p>
              </div>
              <button
                type="button"
                onClick={() => copy(r.source)}
                className="shrink-0 rounded-lg bg-stone-900 px-3 py-2 text-xs font-semibold text-white"
                aria-label={`Copy your ${r.label} link`}
              >
                {copied === r.source ? "✓ Copied" : "Copy link"}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
