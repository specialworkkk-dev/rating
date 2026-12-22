"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DealTile, SavedRow } from "@/components/NearbyDeal";
import { ShopCard } from "@/components/NearbyParts";
import { shareOut, useSaved } from "@/components/useNearbySaved";
import { categoryById, distanceKm } from "@/lib/dealsCore";
import { categoryCounts, filterShops, flattenDeals, pickStrips, SORTS, sortShops } from "@/lib/nearbyUi";

const KEY = "nb_loc";
const STALE_MS = 90_000; // coming back to the app after this long brings fresh prices
const noScrollbar = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

function Strip({ title, sub, children, onMore }) {
  return (
    <section aria-label={title} className="space-y-2">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="text-lg leading-tight font-extrabold">{title}</h2>
          {sub && <p className="text-xs text-stone-500">{sub}</p>}
        </div>
        {onMore && (
          <button type="button" onClick={onMore} className="shrink-0 text-sm font-bold text-sky-700">
            See all ›
          </button>
        )}
      </div>
      <div className={`-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 ${noScrollbar}`}>{children}</div>
    </section>
  );
}

function Highlight({ emoji, title, sub, tone, onClick }) {
  return (
    <button type="button" onClick={onClick} className={`relative w-40 shrink-0 snap-start overflow-hidden rounded-2xl p-3 text-left text-white shadow-sm active:scale-[0.97] ${tone}`}>
      <span className="absolute -top-4 -right-3 text-6xl opacity-25" aria-hidden="true">{emoji}</span>
      <span className="block text-2xl" aria-hidden="true">{emoji}</span>
      <span className="mt-1 block text-base leading-tight font-extrabold">{title}</span>
      <span className="block text-xs opacity-90">{sub}</span>
    </button>
  );
}

const chip = (on) => `shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold ring-1 transition active:scale-95 ${on ? "bg-sky-700 text-white ring-sky-700" : "bg-white text-stone-700 ring-stone-300"}`;

/**
 * The customer app. The list is the same for everyone (so it is shared and fast); sorting by distance, searching,
 * filters and saved products all happen here, on the phone, so a customer's position and favourites never leave it.
 */
export default function NearbyApp() {
  const [shops, setShops] = useState(null); // null until the answer arrives
  const [failed, setFailed] = useState(false);
  const [loc, setLoc] = useState(null); // { lat, lng }
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [under, setUnder] = useState(null); // rupees, or null
  const [sortKey, setSortKey] = useState(null); // null = the best default for now
  const [tab, setTab] = useState("home"); // home | saved
  const [status, setStatus] = useState("idle"); // idle | locating | denied | error
  const saved = useSaved();
  const searchRef = useRef(null);
  const listRef = useRef(null);
  const loadedAt = useRef(0);

  async function load() {
    setFailed(false);
    try {
      const res = await fetch("/api/nearby");
      if (!res.ok) throw new Error("bad");
      setShops((await res.json()).shops);
      loadedAt.current = Date.now();
    } catch {
      setFailed(true);
    }
  }

  useEffect(() => {
    load();
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && Number.isFinite(s.lat) && Number.isFinite(s.lng) && Date.now() - s.at < 7 * 86400e3) setLoc({ lat: s.lat, lng: s.lng });
      else if (s) localStorage.removeItem(KEY);
    } catch {}
    if (new URLSearchParams(location.search).get("tab") === "saved") setTab("saved");
    const back = () => document.visibilityState === "visible" && Date.now() - loadedAt.current > STALE_MS && load();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);

  const withDistance = useMemo(() => (shops ? shops.map((s) => ({ ...s, distanceKm: loc ? Math.round(distanceKm(loc, s) * 100) / 100 : null })) : null), [shops, loc]);
  const sort = sortKey && (sortKey !== "near" || loc) ? sortKey : loc ? "near" : "top";
  const filtering = Boolean(q.trim() || category || under != null);
  const result = useMemo(() => (withDistance ? sortShops(filterShops(withDistance, { q, category, under }), sort) : null), [withDistance, q, category, under, sort]);
  const strips = useMemo(() => (withDistance ? pickStrips(withDistance) : null), [withDistance]);
  const cats = useMemo(() => (withDistance ? categoryCounts(withDistance) : []), [withDistance]);
  const allDeals = useMemo(() => (withDistance ? flattenDeals(withDistance) : []), [withDistance]);
  const savedDeals = useMemo(() => saved.ids.map((id) => allDeals.find((d) => d.id === id)).filter(Boolean), [saved.ids, allDeals]);
  const productCount = result ? result.reduce((n, s) => n + s.deals.length, 0) : 0;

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

  const toList = () => setTimeout(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  const pick = (key) => () => {
    setSortKey(key);
    toList();
  };
  const clearAll = () => {
    setQ("");
    setCategory("");
    setUnder(null);
  };
  const go = (t) => {
    setTab(t);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const sortChips = Object.entries(SORTS).filter(([k, v]) => !v.needsLocation || loc);

  return (
    <div className="space-y-5 pb-24">
      {/* Hero: where you are, and search */}
      <section className="relative -mx-4 -mt-4 space-y-3 overflow-hidden rounded-b-[2rem] bg-gradient-to-br from-sky-700 via-sky-600 to-cyan-500 px-4 pt-5 pb-5 text-white shadow-md">
        <span className="pointer-events-none absolute -top-10 -right-8 size-40 rounded-full bg-white/10" aria-hidden="true" />
        <span className="pointer-events-none absolute -bottom-12 -left-6 size-32 rounded-full bg-white/10" aria-hidden="true" />
        <h1 className="relative text-2xl leading-tight font-extrabold">
          Discounts near you <span aria-hidden="true">🎉</span>
        </h1>
        <p className="relative -mt-1 text-sm text-sky-50">Real offers from shops around you. Free, no login.</p>
        {loc ? (
          <p className="relative flex items-center justify-between gap-2 rounded-2xl bg-white/15 px-4 py-2.5 text-sm font-semibold backdrop-blur">
            <span>📍 Nearest shops first</span>
            <button type="button" onClick={forget} className="rounded-lg bg-white/25 px-3 py-1.5 text-xs font-bold">Stop</button>
          </p>
        ) : (
          <button type="button" onClick={locate} disabled={status === "locating"} className="relative w-full rounded-2xl bg-white py-3 text-base font-extrabold text-sky-800 shadow disabled:opacity-70">
            {status === "locating" ? "Finding where you are…" : "📍 Show shops near me"}
          </button>
        )}
        {status === "denied" && <p role="alert" className="relative rounded-xl bg-white/15 px-3 py-2 text-sm">Location is blocked, so we can’t sort by distance. You can still search by area below, or allow location for this site in your browser settings.</p>}
        {status === "error" && <p role="alert" className="relative rounded-xl bg-white/15 px-3 py-2 text-sm">Couldn’t find your location. Try again, or search by area below.</p>}
        <div className="relative">
          <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-lg" aria-hidden="true">🔍</span>
          <input
            ref={searchRef}
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setTab("home");
            }}
            maxLength={60}
            placeholder="Search an area, shop or product"
            aria-label="Search an area, shop or product"
            className="w-full rounded-2xl border-0 bg-white py-3 pr-4 pl-11 text-base text-ink shadow outline-none placeholder:text-stone-500 focus:ring-2 focus:ring-amber-300"
          />
        </div>
      </section>

      {failed && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>Couldn’t load the shops. Check your internet.</span>
          <button type="button" onClick={load} className="shrink-0 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white">Try again</button>
        </div>
      )}

      {tab === "saved" ? (
        <section className="space-y-3" aria-label="Saved products">
          <h2 className="text-xl font-extrabold">❤️ Saved</h2>
          {shops === null ? (
            failed ? null : <div className="h-28 animate-pulse rounded-2xl bg-stone-200/70" aria-hidden="true" />
          ) : savedDeals.length === 0 ? (
            <div className="rounded-3xl bg-white px-5 py-10 text-center ring-1 ring-stone-200">
              <p className="text-5xl" aria-hidden="true">🤍</p>
              <p className="mt-3 font-bold">Nothing saved yet</p>
              <p className="mt-1 text-sm text-stone-600">Tap the heart on a product to keep it here. Saved products disappear when the offer ends.</p>
              <button type="button" onClick={() => go("home")} className="mt-4 rounded-full bg-sky-700 px-5 py-2.5 text-sm font-bold text-white">Browse deals</button>
            </div>
          ) : (
            <>
              {savedDeals.map((d) => <SavedRow key={d.id} d={d} />)}
              <p className="text-center text-xs text-stone-500">Saved on this phone only.</p>
            </>
          )}
        </section>
      ) : shops === null ? (
        failed ? null : (
          <div className="space-y-4" aria-hidden="true">
            <div className="flex gap-3 overflow-hidden">{[0, 1, 2].map((i) => <div key={i} className="h-24 w-40 shrink-0 animate-pulse rounded-2xl bg-stone-200/70" />)}</div>
            <div className="flex gap-3 overflow-hidden">{[0, 1, 2].map((i) => <div key={i} className="h-60 w-44 shrink-0 animate-pulse rounded-2xl bg-stone-200/70" />)}</div>
            <div className="h-52 animate-pulse rounded-3xl bg-stone-200/70" />
          </div>
        )
      ) : (
        <>
          {/* Offer highlights (only when nothing is being searched) */}
          {!filtering && strips && allDeals.length > 0 && (
            <div className={`-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 ${noScrollbar}`}>
              {strips.bestPercent > 0 && <Highlight emoji="🔥" title={`Up to ${strips.bestPercent}% off`} sub="Biggest discounts" tone="bg-gradient-to-br from-rose-600 to-orange-500" onClick={pick("top")} />}
              {strips.endingToday > 0 && <Highlight emoji="⏰" title={`${strips.endingToday} ending today`} sub="Grab them now" tone="bg-gradient-to-br from-amber-500 to-red-500" onClick={pick("ending")} />}
              {strips.newToday > 0 && <Highlight emoji="🆕" title={`${strips.newToday} new`} sub="Just added" tone="bg-gradient-to-br from-emerald-600 to-teal-500" onClick={pick("newest")} />}
              <Highlight emoji="🏪" title={`${shops.length} shop${shops.length === 1 ? "" : "s"}`} sub={loc ? "Nearest first" : "With offers today"} tone="bg-gradient-to-br from-violet-600 to-indigo-500" onClick={toList} />
            </div>
          )}

          {/* Categories */}
          {cats.length > 0 && (
            <div className={`-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 ${noScrollbar}`} role="group" aria-label="Categories">
              {[{ id: "", emoji: "🛍️", label: "All" }, ...cats.map((c) => ({ id: c.id, emoji: categoryById(c.id)?.emoji || "🏷️", label: categoryById(c.id)?.en || c.id }))].map((c) => (
                <button key={c.id || "all"} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)} className="flex w-[4.5rem] shrink-0 flex-col items-center gap-1.5 active:scale-95">
                  <span className={`grid size-14 place-items-center rounded-full text-2xl shadow-sm ring-2 transition ${category === c.id ? "bg-sky-50 ring-sky-600" : "bg-white ring-stone-200"}`} aria-hidden="true">{c.emoji}</span>
                  <span className={`text-center text-[11px] leading-tight font-semibold ${category === c.id ? "text-sky-800" : "text-stone-600"}`}>{c.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* Home strips */}
          {!filtering && strips && (
            <>
              {strips.ending.length > 0 && (
                <Strip title="⏰ Ending soon" sub="Offers that finish in the next few days" onMore={pick("ending")}>
                  {strips.ending.map((d) => <DealTile key={d.id} d={d} />)}
                </Strip>
              )}
              {strips.top.length > 0 && (
                <Strip title="🔥 Biggest discounts" sub="The most you can save" onMore={pick("top")}>
                  {strips.top.map((d) => <DealTile key={d.id} d={d} />)}
                </Strip>
              )}
              {strips.fresh.length > 0 && (
                <Strip title="🆕 Just added" sub="Fresh offers from today and yesterday" onMore={pick("newest")}>
                  {strips.fresh.map((d) => <DealTile key={d.id} d={d} />)}
                </Strip>
              )}
            </>
          )}

          {/* The shops */}
          <section ref={listRef} className="scroll-mt-4 space-y-3" aria-label="Shops">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold">{filtering ? `${productCount} product${productCount === 1 ? "" : "s"} in ${result.length} shop${result.length === 1 ? "" : "s"}` : "🏪 All shops"}</h2>
              {filtering && (
                <button type="button" onClick={clearAll} className="rounded-full bg-stone-200 px-3 py-1.5 text-xs font-bold text-stone-700">Clear filters ✕</button>
              )}
            </div>
            <div className={`-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 ${noScrollbar}`} role="group" aria-label="Sort and filter">
              {sortChips.map(([k, v]) => (
                <button key={k} type="button" aria-pressed={sort === k} onClick={() => setSortKey(k)} className={chip(sort === k)}>{v.label}</button>
              ))}
              <button type="button" aria-pressed={under === 500} onClick={() => setUnder(under === 500 ? null : 500)} className={chip(under === 500)}>Under ₹500</button>
              <button type="button" aria-pressed={under === 1000} onClick={() => setUnder(under === 1000 ? null : 1000)} className={chip(under === 1000)}>Under ₹1000</button>
            </div>
            {result.length === 0 ? (
              <div className="rounded-3xl bg-white px-5 py-10 text-center ring-1 ring-stone-200">
                <p className="text-5xl" aria-hidden="true">🔎</p>
                <p className="mt-3 text-stone-700">{filtering ? "Nothing matches. Try another area, product or category." : "No discounts are listed right now. Please check again soon."}</p>
                {filtering && <button type="button" onClick={clearAll} className="mt-4 rounded-full bg-sky-700 px-5 py-2.5 text-sm font-bold text-white">Show everything</button>}
              </div>
            ) : (
              result.map((s) => <ShopCard key={s.slug} s={s} />)
            )}
          </section>
        </>
      )}

      {/* Bottom bar, like a shopping app */}
      <nav aria-label="App menu" className="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white/95 backdrop-blur" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="mx-auto grid max-w-xl grid-cols-4 text-[11px] font-semibold text-stone-500">
          {[
            { k: "home", icon: "🏠", label: "Home", on: tab === "home", act: () => go("home") },
            { k: "search", icon: "🔍", label: "Search", on: false, act: () => { setTab("home"); window.scrollTo({ top: 0, behavior: "smooth" }); setTimeout(() => searchRef.current?.focus(), 250); } },
            { k: "saved", icon: "❤️", label: "Saved", on: tab === "saved", act: () => go("saved"), badge: saved.ids.length },
            { k: "share", icon: "📤", label: "Share app", on: false, act: () => shareOut({ title: "Nearby Deals", text: "🏷️ Discounts from shops near you! See today’s offers, get directions or call the shop. Free, no login:", url: `${location.origin}/nearby` }) },
          ].map((b) => (
            <button key={b.k} type="button" onClick={b.act} aria-current={b.on ? "page" : undefined} className={`relative flex flex-col items-center gap-0.5 py-2.5 active:bg-stone-100 ${b.on ? "text-sky-700" : ""}`}>
              <span className="text-xl leading-none" aria-hidden="true">{b.icon}</span>
              {b.label}
              {b.on && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-sky-600" />}
              {b.badge > 0 && <span className="absolute top-1 right-[28%] grid min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold text-white">{b.badge}</span>}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
