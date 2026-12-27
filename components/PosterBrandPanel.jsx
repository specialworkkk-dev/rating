"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { card } from "./ui";

function Switch({ on, busy, label, onClick }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={busy}
      onClick={onClick}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${on ? "bg-emerald-600" : "bg-stone-300"}`}
    >
      <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-6" : "translate-x-1"}`} />
    </button>
  );
}

/** Admin: put the "Nearby Deals" logo and line above the QR on this shop's posters. Both off until switched on here. */
export default function PosterBrandPanel({ shopId, rating: r0, nearby: n0, line }) {
  const router = useRouter();
  const [rating, setRating] = useState(r0);
  const [nearby, setNearby] = useState(n0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function send(body, okText) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/shops/${shopId}/poster-brand`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setRating(json.rating);
      setNearby(json.nearby);
      setMsg({ ok: true, text: okText });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${card} space-y-3`} data-testid="poster-brand-panel">
      <div>
        <h2 className="font-semibold">🏷️ Nearby Deals badge on the posters</h2>
        <p className="mt-1 text-xs text-muted">
          Prints our logo and the line “{line}” right above the QR, so customers trust the code. Off until you switch it on. The logo and the line are set once for the whole app (Admin → Deals → Poster badge).
        </p>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 px-3 py-2.5">
        <div>
          <p className="text-sm font-medium">Rating QR poster</p>
          <p className="text-xs text-muted">The poster the owner prints for “Scan &amp; rate us” (all designs).</p>
        </div>
        <Switch on={rating} busy={busy} label="Badge on the rating QR poster" onClick={() => send({ rating: !rating }, rating ? "Switched off. The rating poster is as before." : "Switched on. The rating poster now has the badge above the QR.")} />
      </div>
      <div className="flex items-center justify-between gap-3 rounded-xl bg-stone-50 px-3 py-2.5">
        <div>
          <p className="text-sm font-medium">Nearby Deals poster</p>
          <p className="text-xs text-muted">The “Shop poster” whose QR opens the shop in the Nearby Deals app (and this shop’s picture in Share the app).</p>
        </div>
        <Switch on={nearby} busy={busy} label="Badge on the Nearby Deals poster" onClick={() => send({ nearby: !nearby }, nearby ? "Switched off. The Nearby Deals poster is as before." : "Switched on. The Nearby Deals poster now has the badge above the QR.")} />
      </div>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
          {msg.text}
        </p>
      )}
      <p className="text-xs text-muted">The “QR code only” picture stays plain, and the share banners are not changed.</p>
    </section>
  );
}
