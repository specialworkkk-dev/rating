"use client";

import { useEffect, useRef, useState } from "react";
import ShopFront from "@/components/ShopFront";
import NearbyHours from "@/components/NearbyHours";
import { TimeChip } from "@/components/NearbyDeal";
import { useNb } from "@/components/NbLang";
import { savedLocation } from "@/components/nearbyGuide";
import { mapsUrl, tap } from "@/components/nearbyTap";
import { rememberHeading } from "@/components/nearbyRecent";
import { fillNb, fmtDistT } from "@/lib/nearbyLang";
import { arrowAngle, bearingDeg, compassPoint, distanceM, guideUsable, hasArrived, headingOf, unwrapAngle, walkUrl } from "@/lib/walkCore";

const DIR_KEY = { n: "dirN", ne: "dirNE", e: "dirE", se: "dirSE", s: "dirS", sw: "dirSW", w: "dirW", nw: "dirNW" };
const PATH = "M60 170 C 60 110, 150 150, 170 100 S 250 85, 250 40";
const reduceMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The animated dotted path from "you" to the shop, with a small walker dot moving along it. */
function PathScene({ shop }) {
  const { t } = useNb();
  const [calm, setCalm] = useState(true);
  useEffect(() => setCalm(reduceMotion()), []);
  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-50 via-white to-sky-50 ring-1 ring-stone-200" data-testid="walk-scene">
      <svg viewBox="0 0 320 200" className="absolute inset-0 size-full" aria-hidden="true">
        <path d={PATH} fill="none" stroke="#a7f3d0" strokeWidth="9" strokeLinecap="round" opacity="0.6" />
        <path d={PATH} fill="none" stroke="#047857" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="2 9" className="nb-path" />
        {!calm && (
          <circle r="6" fill="#f59e0b" stroke="#fff" strokeWidth="2">
            <animateMotion dur="5s" repeatCount="indefinite" path={PATH} />
          </circle>
        )}
      </svg>
      <span className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: "18.75%", top: "85%" }}>
        <span className="nb-you relative block size-4 rounded-full bg-blue-600 ring-4 ring-white" />
        <span className="absolute top-5 left-1/2 -translate-x-1/2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap text-blue-700 shadow-sm">{t.walkYou}</span>
      </span>
      <span className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: "78.1%", top: "20%" }}>
        {shop.photoUrl || shop.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shop.photoUrl || shop.logoUrl} alt="" className="size-14 rounded-2xl bg-white object-cover shadow-lg ring-4 ring-white" />
        ) : (
          <span className="grid size-14 place-items-center rounded-2xl bg-emerald-700 text-xl font-extrabold text-white shadow-lg ring-4 ring-white" aria-hidden="true">{Array.from(shop.name)[0]?.toUpperCase() || "🏪"}</span>
        )}
        <span className="absolute top-[3.75rem] left-1/2 max-w-[9rem] -translate-x-1/2 truncate rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm">{shop.name}</span>
      </span>
    </div>
  );
}

/**
 * "Guide me": a live arrow and the distance left. The phone's position and compass are read only here, only after the customer taps the
 * button (that is when the phone asks for permission), only while this is open, and are never sent or saved. The one thing that leaves the
 * phone is the anonymous "arrived" count, once, when the customer is within 50 m and the phone is sure about it.
 */
function LiveGuide({ shop }) {
  const { t } = useNb();
  const [state, setState] = useState("idle"); // idle | wait | live | denied | weak | arrived
  const [dist, setDist] = useState(null);
  const [angle, setAngle] = useState(null);
  const [hasCompass, setHasCompass] = useState(true);
  const watch = useRef(null);
  const onOrient = useRef(null);
  const bearing = useRef(null);
  const heading = useRef(null);
  const sentArrival = useRef(false);
  const run = useRef(0); // each start gets a number; stopping or leaving moves it on, so a start that was waiting for a permission prompt knows it is out of date
  const shown = useRef(null); // the angle as drawn (not wrapped to 0-360), so the arrow never spins the long way round
  const compassTimer = useRef(null);

  const stop = () => {
    run.current += 1;
    clearTimeout(compassTimer.current);
    if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    if (onOrient.current) {
      window.removeEventListener("deviceorientationabsolute", onOrient.current, true);
      window.removeEventListener("deviceorientation", onOrient.current, true);
      onOrient.current = null;
    }
  };
  useEffect(() => stop, []); // leaving the screen switches the guide off

  const refreshArrow = () => {
    const a = arrowAngle(heading.current, bearing.current);
    if (a == null) return setAngle(null);
    shown.current = unwrapAngle(shown.current, a);
    setAngle(shown.current);
  };

  async function start() {
    if (!navigator.geolocation) return setState("denied");
    stop(); // never two guides at once
    const mine = run.current;
    setHasCompass(true);
    shown.current = null;
    setState("wait");
    // iPhone asks for the compass separately, and only from a tap (this is one).
    try {
      if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
        const r = await DeviceOrientationEvent.requestPermission();
        if (r !== "granted") setHasCompass(false);
      }
    } catch {
      setHasCompass(false);
    }
    if (mine !== run.current) return; // stopped (or the screen closed) while the phone was asking
    let seenHeading = false;
    onOrient.current = (e) => {
      const h = headingOf(e);
      if (h == null) return;
      seenHeading = true;
      heading.current = h;
      refreshArrow();
    };
    window.addEventListener("deviceorientationabsolute", onOrient.current, true);
    window.addEventListener("deviceorientation", onOrient.current, true);
    compassTimer.current = setTimeout(() => !seenHeading && setHasCompass(false), 3000);
    watch.current = navigator.geolocation.watchPosition(
      (p) => {
        const here = { lat: p.coords.latitude, lng: p.coords.longitude };
        const m = distanceM(here, shop);
        if (!guideUsable(p.coords.accuracy)) {
          setState((s) => (s === "arrived" ? s : "weak"));
          return;
        }
        bearing.current = bearingDeg(here, shop);
        setDist(m);
        refreshArrow();
        if (hasArrived(m, p.coords.accuracy)) {
          setState("arrived");
          if (!sentArrival.current) {
            sentArrival.current = true;
            tap(shop.slug, "arrived", shop); // anonymous, once per phone per shop per day
          }
          stop(); // the guide has done its job: the position is no longer read
        } else setState("live");
      },
      (err) => {
        if (err.code === 1) {
          stop();
          setState("denied");
        } else setState((s) => (s === "arrived" ? s : "weak")); // a passing hiccup (a tunnel, a slow fix): keep watching, it recovers by itself
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
  }

  if (state === "idle") {
    return (
      <div className="space-y-2 rounded-2xl bg-white p-3 ring-1 ring-stone-200" data-testid="guide-idle">
        <button type="button" onClick={start} className="w-full rounded-xl bg-sky-600 py-3 text-base font-extrabold text-white shadow-sm active:scale-[0.98]" data-testid="guide-start">{t.guideBtn}</button>
        <p className="text-xs text-stone-600">{t.guideAsk}</p>
      </div>
    );
  }
  const km = dist == null ? null : dist / 1000;
  return (
    <div className="space-y-2 rounded-2xl bg-white p-3 text-center ring-1 ring-stone-200" aria-live="polite" data-testid="guide-live" data-state={state}>
      {state === "wait" && <p className="py-2 text-sm font-semibold text-stone-700">{t.guideWait}</p>}
      {state === "denied" && <p className="py-1 text-sm font-semibold text-red-800">{t.guideDenied}</p>}
      {state === "weak" && <p className="py-1 text-sm font-semibold text-amber-900">{t.guideWeak}</p>}
      {state === "arrived" && <p className="py-2 text-base font-extrabold text-emerald-800">{t.guideArrived}</p>}
      {state === "live" && (
        <>
          {angle != null && hasCompass ? (
            <svg viewBox="0 0 100 100" className="nb-arrow mx-auto size-24" style={{ transform: `rotate(${angle}deg)` }} role="img" aria-label={t.guideAria}>
              <circle cx="50" cy="50" r="46" fill="#ecfdf5" stroke="#a7f3d0" strokeWidth="3" />
              <path d="M50 12 L72 62 L50 52 L28 62 Z" fill="#047857" />
            </svg>
          ) : (
            <p className="text-4xl" aria-hidden="true">🧭</p>
          )}
          <p className="text-2xl font-extrabold tabular-nums">{fillNb(t.guideTogo, { d: fmtDistT(t, km).split(" · ")[0] })}</p>
          <p className="text-xs text-stone-600">{hasCompass ? t.guideOnly : t.guideNoCompass}</p>
        </>
      )}
      {state !== "arrived" && state !== "denied" && <button type="button" onClick={() => { stop(); setState("idle"); }} className="text-xs font-bold text-stone-600 underline">{t.guideStop}</button>}
    </div>
  );
}

/**
 * The walk preview: shown when a customer taps Directions (if the admin switched it on). The animated path, how far and how long, which way
 * to head, whether the shop is open, how many are going today, how long the offer lasts, the shop photo and the owner's landmark / entrance
 * photo. "Start walking" opens Google Maps in walking mode and counts the directions tap; "Skip preview" does the same at once and is remembered.
 */
export default function WalkGuide({ deal, shop, flags, onClose, onSkip }) {
  const { t } = useNb();
  const box = useRef(null);
  const [from] = useState(() => (typeof window === "undefined" ? null : savedLocation()));
  const km = shop.distanceKm ?? (from ? distanceM(from, shop) / 1000 : null);
  const dir = from ? compassPoint(bearingDeg(from, shop)) : null;
  const go = () => {
    tap(shop.slug, "directions", shop); // a directions tap is counted only now, when the customer really sets off
    rememberHeading(shop, deal);
    setTimeout(onClose, 0);
  };
  const skip = () => {
    tap(shop.slug, "directions", shop);
    rememberHeading(shop, deal);
    onSkip();
  };
  useEffect(() => {
    box.current?.focus();
    const key = (e) => {
      if (e.key === "Escape") return e.stopPropagation(), onClose();
      if (e.key !== "Tab" || !box.current) return;
      e.stopPropagation(); // keep Tab inside this pop-up
      const items = [...box.current.querySelectorAll('a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) (e.preventDefault(), last.focus());
      else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [onClose]);
  return (
    <div className="nb-fade fixed inset-0 z-[55] flex items-end justify-center bg-stone-900/70 backdrop-blur-[2px]" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t.walkTitle} className="nb-sheet max-h-[94dvh] w-full max-w-xl space-y-3 overflow-y-auto overscroll-contain rounded-t-[2rem] bg-stone-50 px-4 pt-3 shadow-2xl outline-none" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }} data-testid="walk-guide">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold">{t.walkTitle}</h2>
          <button type="button" onClick={onClose} aria-label={t.walkClose} className="nb-hit grid size-10 place-items-center rounded-full bg-white text-lg font-bold shadow ring-1 ring-black/5 active:scale-90">✕</button>
        </div>
        <PathScene shop={shop} />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {km != null && <p className="text-xl font-extrabold tabular-nums" data-testid="walk-dist">{fmtDistT(t, km)}</p>}
          {dir && <p className="text-sm font-semibold text-stone-600">{fillNb(t.walkHead, { dir: t[DIR_KEY[dir]] })}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <NearbyHours hours={shop.hours} />
          {shop.going > 0 && <p className="text-xs font-bold text-emerald-800">{fillNb(t.goingToday, { n: shop.going })}</p>}
          <TimeChip d={deal} />
        </div>
        {flags.compass && <LiveGuide shop={shop} />}
        {shop.landmark && (
          <p className="rounded-2xl bg-amber-50 px-3 py-2.5 text-sm font-semibold text-amber-950 ring-1 ring-amber-200" data-testid="walk-landmark">
            <span className="mr-1 text-[11px] font-extrabold tracking-wide text-amber-800 uppercase">{t.walkLandmark}</span> 📍 {shop.landmark}
          </p>
        )}
        {shop.entranceUrl && (
          <div data-testid="walk-entrance">
            <p className="mb-1 text-[11px] font-extrabold tracking-wide text-stone-600 uppercase">{t.walkEntrance}</p>
            <ShopFront url={shop.entranceUrl} name={shop.name} caption={false} />
          </div>
        )}
        {shop.photoUrl && (
          <div>
            <p className="mb-1 text-[11px] font-extrabold tracking-wide text-stone-600 uppercase">{t.walkShopPhoto}</p>
            <ShopFront url={shop.photoUrl} name={shop.name} caption={false} />
          </div>
        )}
        <div className="sticky bottom-0 -mx-4 space-y-1 bg-stone-50/95 px-4 pt-2 pb-1 shadow-[0_-8px_12px_-8px_rgba(0,0,0,0.12)] backdrop-blur">
          <a href={walkUrl(shop.lat, shop.lng)} target="_blank" rel="noopener noreferrer" onClick={go} className="nb-ring block w-full rounded-2xl bg-emerald-700 py-4 text-center text-lg font-extrabold text-white shadow active:scale-[0.98]" data-testid="walk-start">🚶 {t.walkStart}</a>
          <p className="text-center text-xs text-stone-500">{t.walkOpenMaps}</p>
          <a href={mapsUrl(shop.lat, shop.lng)} target="_blank" rel="noopener noreferrer" onClick={skip} className="mx-auto grid min-h-10 place-items-center px-3 text-sm font-bold text-stone-600 underline" data-testid="walk-skip">{t.walkSkip}</a>
        </div>
      </div>
    </div>
  );
}
