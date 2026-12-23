"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import ShopFront from "@/components/ShopFront";
import { OffBadge, Photo, Price, SaveButton, ShareButton, TimeChip } from "@/components/NearbyDeal";
import { mapsUrl, react, tap, telHref } from "@/components/nearbyTap";
import { categoryById, fmtKm } from "@/lib/dealsCore";

const endFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** The photo, whole, on a stage that tilts in 3D as a finger moves over it (and sways by itself until touched). */
function Stage({ d }) {
  const tilt = useRef(null);
  const [touched, setTouched] = useState(false);
  const move = (e) => {
    const el = tilt.current;
    if (!el) return;
    const r = el.parentElement.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    if (!touched) setTouched(true);
    el.style.transform = `rotateY(${(x * 34).toFixed(1)}deg) rotateX(${(-y * 26).toFixed(1)}deg) scale(1.03)`;
  };
  const rest = () => {
    if (tilt.current) tilt.current.style.transform = "";
  };
  return (
    <div className="nb-scene relative mx-auto h-[19rem] w-full max-w-sm touch-pan-y select-none" onPointerMove={move} onPointerLeave={rest} onPointerUp={rest} onPointerCancel={rest}>
      <div ref={tilt} className={`nb-tilt nb-3d relative size-full ${touched ? "" : "nb-sway"}`}>
        <div className="relative size-full overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-black/5">
          <Photo d={d} fill pad="p-5" className="size-full" />
          <OffBadge percent={d.percent} className="!left-4 scale-125 origin-top" />
        </div>
      </div>
    </div>
  );
}

/**
 * One product, big: the full photo (never cropped), the price, which shop has it, and the Directions button, because
 * the offer is taken at the shop. Mounted once; any product card opens it with openProduct().
 */
export default function ProductSheet() {
  const [open, setOpen] = useState(null); // { deal, shop }
  const closeBtn = useRef(null);
  const pushed = useRef(false);
  const router = useRouter();
  const path = usePathname();

  // The sheet lives in the layout, so it would stay over the next page: close it whenever the page changes.
  useEffect(() => {
    setOpen(null);
    pushed.current = false;
  }, [path]);

  // To the shop page: step back out of the sheet's history entry first, so "back" from the shop page is one tap.
  const goShop = (e, url) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0) return; // "open in a new tab" keeps working
    e.preventDefault();
    if (url === path) return close(); // already on that shop's page: just close the sheet
    if (!pushed.current || !window.history.state?.nbSheet) {
      pushed.current = false;
      return router.push(url);
    }
    let timer;
    const once = () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", once);
      router.push(url);
    };
    window.addEventListener("popstate", once);
    timer = setTimeout(() => window.removeEventListener("popstate", once), 400); // no pop came: don't leave a trap for a later Back
    window.history.back();
  };

  const close = useCallback(() => {
    if (pushed.current && window.history.state?.nbSheet) window.history.back(); // the popstate handler below closes it
    else {
      pushed.current = false;
      setOpen(null);
    }
  }, []);

  useEffect(() => {
    const onOpen = (e) => {
      const { deal, shop } = e.detail || {};
      if (!deal || !shop) return;
      setOpen({ deal, shop });
      tap(shop.slug, "open");
      react(deal.id, "click"); // this product was opened
      if (!pushed.current) {
        window.history.pushState({ ...(window.history.state || {}), nbSheet: 1 }, "");
        pushed.current = true;
      }
    };
    const onPop = () => {
      pushed.current = false;
      setOpen(null);
    };
    window.addEventListener("nb-product", onOpen);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("nb-product", onOpen);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtn.current?.focus();
    const key = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", key);
    };
  }, [open, close]);

  if (!open) return null;
  const { deal: d, shop: s } = open;
  const cat = d.category ? categoryById(d.category) : null;
  const tel = telHref(s.phone);
  const canGo = Number.isFinite(s.lat) && Number.isFinite(s.lng);

  return (
    <div className="nb-fade fixed inset-0 z-50 flex items-end justify-center bg-stone-900/60 backdrop-blur-[2px]" onClick={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal="true" aria-label={d.name} className="nb-sheet relative max-h-[94dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-t-[2rem] bg-stone-50 shadow-2xl" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}>
        <div className="sticky top-0 z-20 flex items-center justify-between px-4 pt-3 pb-1">
          <span className="mx-auto absolute left-1/2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-stone-300" aria-hidden="true" />
          <button ref={closeBtn} type="button" onClick={close} aria-label="Close" className="grid size-9 place-items-center rounded-full bg-white text-lg font-bold shadow ring-1 ring-black/5 active:scale-90">✕</button>
          <div className="flex gap-2">
            <ShareButton deal={d} shop={s} />
            <SaveButton deal={d} />
          </div>
        </div>

        <div className="px-4 pt-2">
          <Stage d={d} />
          <p className="mt-2 text-center text-[11px] font-semibold tracking-wide text-stone-400 uppercase">Slide your finger on the photo</p>
        </div>

        <div className="space-y-3 px-4 pt-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <TimeChip d={d} />
              {cat && <span className="rounded-md bg-stone-200/70 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-stone-600 uppercase">{cat.en}</span>}
            </div>
            <h2 className="mt-1.5 text-xl leading-snug font-extrabold">{d.name}</h2>
            <div className="mt-1">
              <Price d={d} big />
            </div>
            <p className="mt-1 text-sm text-stone-600">
              Offer valid till <b>{endFmt.format(new Date(d.endsAt))}</b>
            </p>
          </div>

          <Link href={`/nearby/shop/${s.slug}`} onClick={(e) => goShop(e, `/nearby/shop/${s.slug}`)} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-stone-200 active:scale-[0.99]">
            {s.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.logoUrl} alt="" className="size-12 shrink-0 rounded-xl bg-white object-cover ring-1 ring-stone-200" />
            ) : (
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-emerald-100 text-xl font-extrabold text-emerald-800" aria-hidden="true">{Array.from(s.name)[0]?.toUpperCase() || "🏪"}</span>
            )}
            <span className="min-w-0 flex-1">
              <b className="block truncate">{s.name}</b>
              <span className="block truncate text-sm text-stone-600">
                📍 {s.area}
                {s.distanceKm != null ? ` · ${fmtKm(s.distanceKm)} away` : ""}
              </span>
            </span>
            <span className="shrink-0 text-sm font-bold text-emerald-700">All offers ›</span>
          </Link>

          {s.photoUrl && <ShopFront url={s.photoUrl} name={s.name} />}

          <p className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-100 to-yellow-50 px-4 py-3 text-[15px] leading-snug font-extrabold text-amber-950">
            <span className="text-2xl" aria-hidden="true">🎁</span>
            <span>
              Want this offer? Tap <span className="whitespace-nowrap rounded-md bg-emerald-700 px-1.5 py-0.5 text-white">🧭 Directions</span> and walk in today!
            </span>
          </p>

          <div className="grid grid-cols-[1.5fr_1fr] gap-2.5">
            {canGo ? (
              <a href={mapsUrl(s.lat, s.lng)} target="_blank" rel="noopener noreferrer" onClick={() => tap(s.slug, "directions")} className="nb-ring rounded-2xl bg-emerald-700 py-3.5 text-center text-base font-extrabold text-white shadow active:scale-[0.98]">
                🧭 Directions
              </a>
            ) : (
              <Link href={`/nearby/shop/${s.slug}`} onClick={(e) => goShop(e, `/nearby/shop/${s.slug}`)} className="rounded-2xl bg-emerald-700 py-3.5 text-center text-base font-extrabold text-white shadow">Open shop page</Link>
            )}
            {tel ? (
              <a href={tel} onClick={() => tap(s.slug, "call")} className="rounded-2xl bg-white py-3.5 text-center text-base font-extrabold text-emerald-800 shadow-sm ring-2 ring-emerald-700 active:scale-[0.98]">
                📞 Call
              </a>
            ) : (
              <span className="rounded-2xl bg-stone-200 py-3.5 text-center text-base font-bold text-stone-500">📞 No phone</span>
            )}
          </div>
          <p className="pb-1 text-center text-xs text-stone-500">Prices and offers are set by the shop. Please confirm at the shop.</p>
        </div>
      </div>
    </div>
  );
}
