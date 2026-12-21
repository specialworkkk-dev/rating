"use client";

import { useEffect, useMemo, useState } from "react";
import { ShopCard } from "@/components/NearbyParts";
import { distanceKm, matchesQuery } from "@/lib/dealsCore";

const KEY = "nb_loc";

/**
 * The list of shops with discounts. The list is the same for everyone (so it is shared and fast);
 * sorting by distance and searching happen here, on the phone, so a customer's position never leaves it.
 */
export default function NearbyApp() {
  const [shops, setShops] = useState(null); // null until the answer arrives
  const [failed, setFailed] = useState(false);
  const [loc, setLoc] = useState(null); // { lat, lng }
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("idle"); // idle | locating | denied | error

  async function load() {
    setFailed(false);
    try {
      const res = await fetch("/api/nearby");
      if (!res.ok) throw new Error("bad");
      setShops((await res.json()).shops);
    } catch {
      setFailed(true);
    }
  }

  useEffect(() => {
    load();
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) || "null");
      if (saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lng) && Date.now() - saved.at < 7 * 86400e3) setLoc({ lat: saved.lat, lng: saved.lng });
      else if (saved) localStorage.removeItem(KEY);
    } catch {}
  }, []);

  const shown = useMemo(() => {
    if (!shops) return null;
    return shops
      .filter((s) => matchesQuery(q, s.name, s.area, s.address, s.deals.map((d) => d.name)))
      .map((s) => ({ ...s, distanceKm: loc ? Math.round(distanceKm(loc, s) * 100) / 100 : null }))
      .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0) || (b.bestPercent || 0) - (a.bestPercent || 0) || a.name.localeCompare(b.name));
  }, [shops, loc, q]);

  function locate() {
    if (!navigator.geolocation) return setStatus("error");
    setStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const where = { lat: p.coords.latitude, lng: p.coords.longitude };
        try {
          localStorage.setItem(KEY, JSON.stringify({ lat: Math.round(where.lat * 1e3) / 1e3, lng: Math.round(where.lng * 1e3) / 1e3, at: Date.now() }));
        } catch {}
        setLoc(where);
        setStatus("idle");
      },
      (err) => setStatus(err.code === 1 ? "denied" : "error"),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 5 * 60_000 }
    );
  }

  function forget() {
    try {
      localStorage.removeItem(KEY);
    } catch {}
    setLoc(null);
  }

  return (
    <div className="space-y-4">
      <section className="space-y-3 rounded-3xl bg-gradient-to-br from-sky-600 to-sky-800 p-5 text-white shadow-md">
        <h1 className="text-2xl leading-tight font-extrabold">Discounts near you</h1>
        <p className="text-sm text-sky-100">Shops around you, and the products they have on discount today.</p>
        {loc ? (
          <p className="flex items-center justify-between gap-2 rounded-2xl bg-white/15 px-4 py-3 text-sm font-semibold">
            <span>📍 Nearest shops first</span>
            <button type="button" onClick={forget} className="rounded-lg bg-white/20 px-3 py-1.5 text-xs font-bold">Stop</button>
          </p>
        ) : (
          <button type="button" onClick={locate} disabled={status === "locating"} className="w-full rounded-2xl bg-white py-3.5 text-base font-extrabold text-sky-800 disabled:opacity-70">
            {status === "locating" ? "Finding where you are…" : "📍 Show shops near me"}
          </button>
        )}
        {status === "denied" && <p role="alert" className="rounded-xl bg-white/15 px-3 py-2 text-sm">Location is blocked, so we can’t sort by distance. You can still search by area below, or allow location for this site in your browser settings.</p>}
        {status === "error" && <p role="alert" className="rounded-xl bg-white/15 px-3 py-2 text-sm">Couldn’t find your location. Try again, or search by area below.</p>}
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={60}
          placeholder="Search an area, shop or product"
          aria-label="Search an area, shop or product"
          className="w-full rounded-2xl border-0 bg-white px-4 py-3 text-base text-ink outline-none placeholder:text-stone-500 focus:ring-2 focus:ring-amber-300"
        />
      </section>

      {failed && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>Couldn’t load the shops. Check your internet.</span>
          <button type="button" onClick={load} className="shrink-0 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white">Try again</button>
        </div>
      )}

      <div className="space-y-3">
        {shown === null ? (
          failed ? null : [0, 1].map((i) => <div key={i} className="h-52 animate-pulse rounded-3xl bg-stone-200/70" aria-hidden="true" />)
        ) : shown.length === 0 ? (
          <p className="rounded-3xl bg-white px-5 py-10 text-center text-stone-600 ring-1 ring-stone-200">{q.trim() ? "No shops match that. Try another area or product." : "No discounts are listed right now. Please check again soon."}</p>
        ) : (
          shown.map((s) => <ShopCard key={s.slug} s={s} />)
        )}
      </div>
    </div>
  );
}
