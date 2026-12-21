"use client";

import { useEffect } from "react";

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
export default function NearbyShopActions({ slug, directionsUrl, phone }) {
  useEffect(() => tap(slug, "open"), [slug]);
  const tel = phone ? phone.replace(/[^\d+]/g, "") : "";
  return (
    <div className="grid grid-cols-2 gap-3">
      <a href={directionsUrl} target="_blank" rel="noopener noreferrer" onClick={() => tap(slug, "directions")} className="rounded-2xl bg-sky-600 py-4 text-center text-base font-bold text-white active:scale-[0.98]">
        🧭 Directions
      </a>
      {tel ? (
        <a href={`tel:${tel}`} onClick={() => tap(slug, "call")} className="rounded-2xl bg-emerald-600 py-4 text-center text-base font-bold text-white active:scale-[0.98]">
          📞 Call
        </a>
      ) : (
        <span className="rounded-2xl bg-stone-200 py-4 text-center text-base font-bold text-stone-500">📞 No phone</span>
      )}
    </div>
  );
}
