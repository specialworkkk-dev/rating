"use client";

import { useEffect } from "react";
import { shareOut } from "@/components/useNearbySaved";

function who() {
  try {
    let d = localStorage.getItem("nb_d");
    if (!d) {
      d = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
      localStorage.setItem("nb_d", d);
    }
    return d;
  } catch {
    return null;
  }
}

function tap(slug, kind) {
  fetch("/api/nearby/tap", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, kind, d: who() }), keepalive: true }).catch(() => {});
}

/** Counts the visit, and the two big buttons count a tap before they open Maps or the phone. */
export default function NearbyShopActions({ slug, directionsUrl, phone, name = "", area = "", best = null }) {
  useEffect(() => tap(slug, "open"), [slug]);
  const tel = phone ? phone.replace(/[^\d+]/g, "") : "";
  const share = () => {
    const url = `${location.origin}/nearby/shop/${slug}`;
    shareOut({ title: `${name} · Nearby Deals`, text: `🏷️ ${best ? `Up to ${best}% off at` : "Offers at"} ${name}${area ? `, ${area}` : ""}. See them: ${url}`, url });
  };
  return (
    <div className="space-y-2.5">
      <p className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-100 to-yellow-50 px-4 py-3 text-[15px] leading-snug font-extrabold text-amber-950 shadow-sm">
        <span className="text-2xl" aria-hidden="true">🎁</span>
        <span>
          Want these offers? Tap <span className="whitespace-nowrap rounded-md bg-sky-600 px-1.5 py-0.5 text-white">🧭 Directions</span> and walk in today!
        </span>
        <span className="ml-auto text-xl font-black text-sky-700 motion-safe:animate-bounce" aria-hidden="true">⬇</span>
      </p>
    <div className="grid grid-cols-[1fr_1fr_auto] gap-2.5">
      <a href={directionsUrl} target="_blank" rel="noopener noreferrer" onClick={() => tap(slug, "directions")} className="rounded-2xl bg-sky-600 py-3.5 text-center text-base font-bold text-white shadow-sm ring-4 ring-amber-300/70 active:scale-[0.98]">
        🧭 Directions
      </a>
      {tel ? (
        <a href={`tel:${tel}`} onClick={() => tap(slug, "call")} className="rounded-2xl bg-emerald-600 py-3.5 text-center text-base font-bold text-white shadow-sm active:scale-[0.98]">
          📞 Call
        </a>
      ) : (
        <span className="rounded-2xl bg-stone-200 py-3.5 text-center text-base font-bold text-stone-500">📞 No phone</span>
      )}
      <button type="button" onClick={share} aria-label="Share this shop" className="grid w-14 place-items-center rounded-2xl bg-white text-xl shadow-sm ring-1 ring-stone-200 active:scale-95">
        📤
      </button>
    </div>
    </div>
  );
}
