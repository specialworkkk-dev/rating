"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import ShopFront from "@/components/ShopFront";
import { OffBadge, Photo, Price, SaveButton, ShareButton, TimeChip } from "@/components/NearbyDeal";
import { mapsUrl, react, tap, telHref, toast } from "@/components/nearbyTap";
import { categoryById } from "@/lib/dealsCore";
import { fillNb, fmtDistT, nbLocale } from "@/lib/nearbyLang";
import { useNb } from "@/components/NbLang";
import { HereLine, SoldNote } from "@/components/NearbyToday";
import { soldToday } from "@/lib/todayCore";
import LkSheet from "@/components/look/LkSheet";
import { RemindButton } from "@/components/NearbyAlerts";
import ReportProblem from "@/components/ReportProblem";
import { beginNav } from "@/components/NbNav";
import { noteOpened, teach } from "@/components/nearbyTaste";
import WalkGuide from "@/components/WalkGuide";
import { rememberHeading } from "@/components/nearbyRecent";
import { loadGuideFlags, setWalkSkipped, walkSkipped } from "@/components/nearbyGuide";
import { useBackLayers } from "@/components/useBackLayers";

const endFmts = {};
const endFmt = (lang) => (endFmts[lang] ||= new Intl.DateTimeFormat(nbLocale(lang), { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }));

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
          <Photo d={d} full fill pad="p-5" className="size-full" />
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
  const { t, lang, look } = useNb();
  const [open, setOpen] = useState(null); // { deal, shop }
  const [flags, setFlags] = useState({ walk: false, report: false }); // the admin's switches for the walk preview and "Something is wrong" (off until turned on)
  const [walk, setWalk] = useState(false); // the walk preview is showing
  const [skipped, setSkipped] = useState(false); // this phone chose "Skip preview"
  const walkOn = useRef(false);
  walkOn.current = walk;
  useBackLayers(walk ? 1 : 0, () => setWalk(false));
  const closeBtn = useRef(null);
  const dialog = useRef(null);
  const overlay = useRef(null);
  const pushed = useRef(false);
  const leaving = useRef(false); // a Back to close is on its way (a slow phone): a second tap must not go back again
  const router = useRouter();
  const path = usePathname();

  // The sheet lives in the layout, so it would stay over the next page: close it whenever the page changes.
  useEffect(() => {
    setOpen(null);
    pushed.current = false;
  }, [path]);

  // To the shop page: step back out of the sheet's history entry first, so "back" from the shop page is one tap.
  const toShop = (url) => {
    beginNav("forward");
    router.push(url);
  };
  const goShop = (e, url) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0) return; // "open in a new tab" keeps working
    e.preventDefault();
    if (url === path) return close(); // already on that shop's page: just close the sheet
    if (!pushed.current || !window.history.state?.nbSheet) {
      pushed.current = false;
      return toShop(url);
    }
    let timer;
    const once = () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", once);
      toShop(url);
    };
    window.addEventListener("popstate", once);
    timer = setTimeout(() => window.removeEventListener("popstate", once), 400); // no pop came: don't leave a trap for a later Back
    window.history.back();
  };

  const close = useCallback(() => {
    if (leaving.current) return;
    if (pushed.current && window.history.state?.nbSheet === pushed.current) {
      leaving.current = true;
      setTimeout(() => (leaving.current = false), 1500); // no pop came: let them try again
      window.history.back(); // the popstate handler below closes it
    } else {
      pushed.current = false;
      setOpen(null);
    }
  }, []);

  // A double tap on ✕ or beside the sheet: the second tap would open whatever is under it, so it is swallowed.
  const tapClose = (e) => {
    const { clientX: x, clientY: y } = e;
    const eat = (again) => {
      if (Math.hypot(again.clientX - x, again.clientY - y) > 40) return;
      again.preventDefault();
      again.stopPropagation();
    };
    window.addEventListener("click", eat, true);
    setTimeout(() => window.removeEventListener("click", eat, true), 450);
    close();
  };

  // Left open (overnight) until its offer ended: close it and say so.
  useEffect(() => {
    if (!open) return;
    let timer;
    const back = () => {
      if (document.visibilityState !== "visible" || !(new Date(open.deal.endsAt).getTime() < Date.now())) return;
      const gone = () => {
        close();
        toast(t.feedEnded);
      };
      if (!walkOn.current) return gone();
      setWalk(false); // the walk screen's own step goes first, then the product's
      timer = setTimeout(gone, 300);
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [open, close, t]);

  useEffect(() => {
    const onOpen = (e) => {
      const { deal, shop } = e.detail || {};
      if (!deal || !shop) return;
      setOpen({ deal, shop });
      setWalk(false);
      setSkipped(walkSkipped());
      loadGuideFlags().then(setFlags);
      tap(shop.slug, "open");
      react(deal.id, "click"); // this product was opened
      if (!shop.ad) noteOpened(deal, shop.from);
      if (!pushed.current) {
        const step = Date.now();
        window.history.pushState({ ...(window.history.state || {}), nbSheet: step }, "");
        pushed.current = step;
      }
    };
    const onPop = () => {
      leaving.current = false;
      // Back from something that was on top of the product (the big photo, the walk screen) lands on the product's own step: it stays.
      if (pushed.current && window.history.state?.nbSheet === pushed.current) return;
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

  // A product still open after 2 seconds is one the customer was looking at (the feed learns from it, on this phone only).
  useEffect(() => {
    if (!open || open.shop.ad) return;
    const timer = setTimeout(() => teach("open", { id: open.deal.id, slug: open.shop.slug, cat: open.deal.category }), 2000);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    const opener = document.activeElement; // the card that was tapped: focus goes back to it when this closes
    document.body.style.overflow = "hidden";
    closeBtn.current?.focus();
    const key = (e) => {
      if (walkOn.current) return; // the walk preview has its own keys
      if (e.key === "Escape") return close();
      if (e.key !== "Tab" || !dialog.current) return;
      // Keep Tab inside the pop-up (a keyboard or screen-reader user must not wander into the page behind it).
      const items = [...dialog.current.querySelectorAll('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !dialog.current.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !dialog.current.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", key);
      // Back to the card that was tapped. A moment later, because closing steps back in the browser history and the router may move focus to the page just after.
      if (opener && opener !== document.body) {
        setTimeout(() => {
          const now = document.activeElement;
          if (document.contains(opener) && (!now || now === document.body || now.id === "nb-main")) opener.focus?.({ preventScroll: true });
        }, 120);
      }
    };
  }, [open, close]);

  // Swipe down to close, like a phone's own sheets: from the top of the sheet (or from its grab bar), the sheet follows the
  // finger; let go past about a third of the way, or flick it, and it closes; otherwise it springs back.
  const isOpen = Boolean(open);
  useEffect(() => {
    const box = dialog.current;
    const back = overlay.current;
    if (!isOpen || !box || !back) return;
    let y0 = null;
    let atTop = false;
    let fromBar = false;
    let t0 = 0;
    let dy = 0;
    let drag = false;
    const shade = (k) => (back.style.backgroundColor = `rgba(28, 25, 23, ${(0.6 * (1 - k)).toFixed(3)})`);
    const settle = (ms) => (box.style.transition = `transform ${ms}ms cubic-bezier(0.2, 0.9, 0.2, 1)`);
    const start = (e) => {
      if (e.touches.length !== 1 || e.target.closest?.(".nb-scene")) return (y0 = null); // a finger on the photo turns the photo
      y0 = e.touches[0].clientY;
      t0 = performance.now();
      atTop = box.scrollTop <= 0;
      fromBar = Boolean(e.target.closest?.("[data-sheet-bar]"));
      dy = 0;
      drag = false;
    };
    const move = (e) => {
      if (y0 == null) return;
      dy = e.touches[0].clientY - y0;
      if (!drag) {
        if (dy < 10 || !(atTop || fromBar) || (!fromBar && box.scrollTop > 0)) return;
        drag = true;
        box.style.animation = "none"; // the opening animation would otherwise keep holding the sheet in place
        box.style.transition = "none";
      }
      if (e.cancelable) e.preventDefault();
      const k = Math.max(0, dy - 10);
      box.style.transform = `translateY(${k}px)`;
      shade(Math.min(1, k / (box.offsetHeight || 600)));
    };
    const end = () => {
      if (y0 == null || !drag) return (y0 = null);
      y0 = null;
      const k = Math.max(0, dy - 10);
      const fast = k / Math.max(1, performance.now() - t0) > 0.6; // a flick
      if (k > 110 || (k > 40 && fast)) {
        settle(200);
        box.style.transform = "translateY(100%)";
        shade(1);
        setTimeout(close, 190);
      } else {
        settle(250);
        box.style.transform = "";
        shade(0);
        setTimeout(() => {
          box.style.transition = "";
          back.style.backgroundColor = "";
        }, 260);
      }
    };
    box.addEventListener("touchstart", start, { passive: true });
    box.addEventListener("touchmove", move, { passive: false });
    box.addEventListener("touchend", end, { passive: true });
    box.addEventListener("touchcancel", end, { passive: true });
    return () => {
      box.removeEventListener("touchstart", start);
      box.removeEventListener("touchmove", move);
      box.removeEventListener("touchend", end);
      box.removeEventListener("touchcancel", end);
    };
  }, [isOpen, close]);

  if (!open) return null;
  const { deal: d, shop: s } = open;
  const cat = d.category ? categoryById(d.category) : null;
  const tel = telHref(s.phone);
  const canGo = Number.isFinite(s.lat) && Number.isFinite(s.lng);
  const preview = canGo && flags.walk && !skipped; // the walk preview comes before Maps (only while the admin has it on)

  const guide = walk && canGo && (
    <WalkGuide
      deal={d}
      shop={s}
      onClose={() => setWalk(false)}
      onSkip={() => {
        setWalkSkipped(true);
        setSkipped(true);
        setWalk(false);
      }}
    />
  );
  if (look)
    return (
      <LkSheet d={d} s={s} till={endFmt(lang).format(new Date(d.endsAt))} tel={tel} canGo={canGo} overlay={overlay} dialog={dialog} closeBtn={closeBtn} onClose={tapClose} onShop={goShop} report={flags.report}
        onPreview={preview ? () => setWalk(true) : null}
        onPreviewAgain={canGo && flags.walk && skipped ? () => { setWalkSkipped(false); setSkipped(false); setWalk(true); } : null}>
        {guide}
      </LkSheet>
    );

  return (
    <div ref={overlay} className="nb-fade fixed inset-0 z-50 flex items-end justify-center bg-stone-900/60 backdrop-blur-[2px]" onClick={(e) => e.target === e.currentTarget && tapClose(e)}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label={d.name} className="nb-sheet relative max-h-[94dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-t-[2rem] bg-stone-50 shadow-2xl">
        <div data-sheet-bar className="sticky top-0 z-20 flex items-center justify-between px-4 pt-3 pb-1">
          <span className="mx-auto absolute left-1/2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-stone-300" aria-hidden="true" />
          <button ref={closeBtn} type="button" onClick={tapClose} aria-label={t.close} className="nb-hit grid size-10 place-items-center rounded-full bg-white text-lg font-bold shadow ring-1 ring-black/5 active:scale-90">✕</button>
          <div className="flex gap-2">
            <ShareButton deal={d} shop={s} />
            <SaveButton deal={d} shop={s} />
          </div>
        </div>

        <div className="px-4 pt-2">
          <Stage d={d} />
          <p className="mt-2 text-center text-xs font-semibold tracking-wide text-stone-500 uppercase">{t.slideHint}</p>
        </div>

        <div className="space-y-3 px-4 pt-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <TimeChip d={d} />
              {cat && <span className="rounded-md bg-stone-200/70 px-1.5 py-0.5 text-xs font-extrabold tracking-wide text-stone-600 uppercase">{cat[lang] || cat.en}</span>}
            </div>
            <h2 className="mt-1.5 text-xl leading-snug font-extrabold">{d.name}</h2>
            <div className="mt-1">
              <Price d={d} big />
            </div>
            <p className="mt-1 text-sm text-stone-600">
              {t.validTill} <b>{endFmt(lang).format(new Date(d.endsAt))}</b>
            </p>
          </div>

          <Link prefetch={false} href={`/nearby/shop/${s.slug}`} onClick={(e) => goShop(e, `/nearby/shop/${s.slug}`)} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-stone-200 active:scale-[0.99]">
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
                {s.distanceKm != null ? ` · ${fillNb(t.away, { d: fmtDistT(t, s.distanceKm) })}` : ""}
              </span>
              <HereLine at={s.hereAt} />
            </span>
            <span className="shrink-0 text-sm font-bold text-emerald-700">{t.allOffers}</span>
          </Link>

          {s.photoUrl && <ShopFront url={s.photoUrl} name={s.name} />}

          <SoldNote d={d} className="rounded-2xl bg-stone-900 px-4 py-3 text-[15px] text-white" />
          {!soldToday(d) && <p className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-100 to-yellow-50 px-4 py-3 text-[15px] leading-snug font-extrabold text-amber-950">
            <span className="text-2xl" aria-hidden="true">🎁</span>
            <span>
              {t.thisOfferWant} <span className="whitespace-nowrap rounded-md bg-emerald-700 px-1.5 py-0.5 text-white">{t.directions}</span> {t.shopWant2}
            </span>
          </p>}

          {canGo && flags.walk && skipped && (
            <button type="button" onClick={() => { setWalkSkipped(false); setSkipped(false); setWalk(true); }} className="mx-auto block min-h-9 text-sm font-bold text-emerald-800 underline" data-testid="walk-again">{t.walkAgain}</button>
          )}
          <RemindButton deal={d} />
          <p className="pb-1 text-center text-xs text-stone-500">{t.confirmShop}</p>
          {flags.report && <ReportProblem key={d.id} slug={s.slug} deal={d} />}
        </div>

        {/* Directions and Call ride at the bottom of the sheet, so they are in reach however long the page above is. */}
        <div data-sheet-actions className="sticky bottom-0 z-10 mt-3 border-t border-stone-200 bg-stone-50/95 px-4 pt-3 shadow-[0_-10px_24px_rgba(0,0,0,0.10)] backdrop-blur" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
          <div className="grid grid-cols-[1.5fr_1fr] gap-2.5">
            {preview ? (
              <button type="button" onClick={() => setWalk(true)} className="nb-ring rounded-2xl bg-emerald-700 py-3.5 text-center text-base font-extrabold text-white shadow active:scale-[0.98]" data-testid="directions-preview">
                {t.directions}
              </button>
            ) : canGo ? (
              <a href={mapsUrl(s.lat, s.lng)} target="_blank" rel="noopener noreferrer" onClick={() => { tap(s.slug, "directions", s, d); rememberHeading(s, d); }} className="nb-ring rounded-2xl bg-emerald-700 py-3.5 text-center text-base font-extrabold text-white shadow active:scale-[0.98]">
                {t.directions}
              </a>
            ) : (
              <Link prefetch={false} href={`/nearby/shop/${s.slug}`} onClick={(e) => goShop(e, `/nearby/shop/${s.slug}`)} className="rounded-2xl bg-emerald-700 py-3.5 text-center text-base font-extrabold text-white shadow">{t.openShop}</Link>
            )}
            {tel ? (
              <a href={tel} onClick={() => tap(s.slug, "call", s)} className="rounded-2xl bg-white py-3.5 text-center text-base font-extrabold text-emerald-800 shadow-sm ring-2 ring-emerald-700 active:scale-[0.98]">
                {t.call}
              </a>
            ) : (
              <span className="rounded-2xl bg-stone-200 py-3.5 text-center text-base font-bold text-stone-500">{t.noPhone}</span>
            )}
          </div>
        </div>
      </div>
      {guide}
    </div>
  );
}
