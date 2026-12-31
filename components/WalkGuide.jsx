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
import { bearingDeg, compassPoint, distanceM, walkUrl } from "@/lib/walkCore";

const DIR_KEY = { n: "dirN", ne: "dirNE", e: "dirE", se: "dirSE", s: "dirS", sw: "dirSW", w: "dirW", nw: "dirNW" };
const PATH = "M60 170 C 60 110, 150 150, 170 100 S 250 85, 250 40";
const WALK_ROUND = "5s"; // one walk from "you" to the shop; .nb-arrive in globals.css lasts as long
const reduceMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** "Go now!" on a bright tag above the walking person, moving along with them. Near the shop it swings from above their head to their left side, clear of the shop and the offer. `calm`: it stands still. */
function GoTag({ text, calm }) {
  const word = useRef(null);
  const [w, setW] = useState(0); // the tag is as wide as its words, whatever the language
  useEffect(() => {
    const measure = () => setW(Math.ceil(word.current?.getComputedTextLength() || 0));
    measure();
    document.fonts?.ready.then(measure);
  }, [text]);
  const half = w / 2 + 11;
  const fade = calm ? null : <animate attributeName="opacity" dur={WALK_ROUND} repeatCount="indefinite" values="1;1;0;0" keyTimes="0;0.4;0.42;1" />; // the little pointer, only while the tag is above
  return (
    <g data-testid="walk-go" opacity={w ? 1 : 0}>
      <g className="nb-go">
        <path d="M-5 -19 L5 -19 L0 -13 Z" fill="#fbbf24" stroke="#fff" strokeWidth="2" strokeLinejoin="round">{fade}</path>
        <g transform="translate(-6 0)">
          {!calm && <animateTransform key={half} attributeName="transform" type="translate" dur={WALK_ROUND} repeatCount="indefinite" values={`-6 0;-10 0;${-(half + 12)} 2;${-(half + 17)} 30;${-(half + 17)} 30`} keyTimes="0;0.4;0.5;0.62;1" />}
          <rect x={-half} y="-42" width={half * 2} height="24" rx="12" fill="#fbbf24" stroke="#fff" strokeWidth="2.5" />
          <text ref={word} y="-25" textAnchor="middle" fontSize="14" fontWeight="900" fill="#022c22">{text}</text>
        </g>
        <path d="M-4 -20 L4 -20 L0 -15 Z" fill="#fbbf24">{fade}</path>
      </g>
    </g>
  );
}

/**
 * The animated dotted path from "you" to the shop: a person walking along it with a "Go now!" tag, rings around the shop, the offer on a tag and
 * "Almost there!" at the end of each round. It is a picture, not a map (the real route opens in Google Maps). Asked for less
 * motion (or on battery saver), it is a still picture of the same thing: the person stands halfway, with the tag.
 */
function PathScene({ shop, deal }) {
  const { t } = useNb();
  const [calm] = useState(reduceMotion); // (this screen only ever opens after a tap, so there is no server-drawn copy to match)
  const photo = shop.photoUrl || shop.logoUrl;
  return (
    <div className="relative isolate aspect-[16/10] w-full overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-50 via-white to-sky-50 ring-1 ring-stone-200" data-testid="walk-scene">
      {!calm && (
        <span className="pointer-events-none absolute -z-10" style={{ left: "78.1%", top: "20%" }} aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} className="nb-radar absolute -top-7 -left-7 size-14 rounded-full border-2 border-amber-500" style={{ animationDelay: `${(-2 * i) / 3}s` }} />
          ))}
        </span>
      )}
      <svg viewBox="0 0 320 200" className="absolute inset-0 size-full" aria-hidden="true">
        <path d={PATH} fill="none" stroke="#a7f3d0" strokeWidth="10" strokeLinecap="round" opacity="0.75" />
        <path d={PATH} fill="none" stroke="#047857" strokeWidth="4" strokeLinecap="round" strokeDasharray="2 9" className="nb-path" />
        <g data-testid="walk-walker" transform={calm ? "translate(170 100)" : undefined}>
          <circle r="15" fill="#34d399" opacity="0.3" />
          <circle r="12" fill="#fff" stroke="#047857" strokeWidth="2.5" />
          <text y="4.5" textAnchor="middle" fontSize="13">🚶</text>
          <GoTag text={`${t.goNow}!`} calm={calm} />
          {/* sets off, slows down and stops just before the shop, then starts again (one round: WALK_ROUND) */}
          {!calm && <animateMotion dur={WALK_ROUND} repeatCount="indefinite" path={PATH} calcMode="spline" keyPoints="0;0.78;0.78" keyTimes="0;0.84;1" keySplines="0.45 0 0.55 1;0 0 1 1" />}
        </g>
      </svg>
      <span className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: "18.75%", top: "85%" }}>
        <span className="nb-you relative block size-4 rounded-full bg-blue-600 shadow-md ring-4 ring-white" />
        <span className="absolute top-4 left-1/2 -translate-x-1/2 rounded-full bg-blue-700 px-2.5 py-0.5 text-[10px] leading-tight font-extrabold whitespace-nowrap text-white uppercase shadow-sm">{t.walkYou}</span>
      </span>
      <span className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: "78.1%", top: "20%" }}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className={`${calm ? "" : "nb-beat "}block size-14 rounded-full bg-white object-cover shadow-lg shadow-amber-500/50 ring-4 ring-amber-400`} />
        ) : (
          <span className={`${calm ? "" : "nb-beat "}grid size-14 place-items-center rounded-full bg-emerald-700 text-xl font-extrabold text-white shadow-lg shadow-amber-500/50 ring-4 ring-amber-400`} aria-hidden="true">{Array.from(shop.name)[0]?.toUpperCase() || "🏪"}</span>
        )}
        <span className="absolute top-[4rem] left-1/2 max-w-[7.5rem] -translate-x-1/2 truncate rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-extrabold text-white shadow-sm">{shop.name}</span>
      </span>
      {deal?.percent > 0 && (
        <span className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: "55.5%", top: "15%" }} data-testid="walk-offer">
          <span className={`${calm ? "" : "nb-beat "}block rounded-full bg-rose-600 px-2.5 py-1 text-xs font-black whitespace-nowrap text-white shadow-md ring-2 ring-white`}>
            {deal.percent}% {t.off}
          </span>
        </span>
      )}
      {!calm && (
        <span className="nb-arrive pointer-events-none absolute top-2 left-3 max-w-[36%] rounded-2xl bg-emerald-700 px-3 py-1 text-[11px] leading-tight font-extrabold text-white shadow-md" aria-hidden="true">
          🎉 {t.walkAlmost}
        </span>
      )}
    </div>
  );
}

/**
 * The walk preview: shown when a customer taps Directions (if the admin switched it on). The animated path, how far and how long, which way
 * to head, whether the shop is open, how many are going today, how long the offer lasts, the shop photo and the owner's landmark / entrance
 * photo. "Start walking" opens Google Maps in walking mode and counts the directions tap; "Skip preview" does the same at once and is remembered.
 * `deal` is empty when they go to the shop itself (from its page or card): then `best`, the shop's biggest discount, is said instead.
 */
export default function WalkGuide({ deal, shop, best = null, onClose, onSkip }) {
  const { t } = useNb();
  const box = useRef(null);
  const [from] = useState(() => (typeof window === "undefined" ? null : savedLocation()));
  const km = shop.distanceKm ?? (from ? distanceM(from, shop) / 1000 : null);
  const dir = from ? compassPoint(bearingDeg(from, shop)) : null;
  const go = () => {
    tap(shop.slug, "directions", shop, deal); // a directions tap is counted only now, when the customer really sets off
    rememberHeading(shop, deal);
    setTimeout(onClose, 0);
  };
  const skip = () => {
    tap(shop.slug, "directions", shop, deal);
    rememberHeading(shop, deal);
    onSkip();
  };
  useEffect(() => {
    box.current?.focus();
    const key = (e) => {
      if (document.querySelector("[data-big-photo]")) return; // a photo is open on top: it closes first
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
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t.walkTitle} className="nb-sheet max-h-[94dvh] w-full max-w-xl space-y-3 overflow-x-hidden overflow-y-auto overscroll-contain rounded-t-[2rem] bg-stone-50 px-4 pt-3 shadow-2xl outline-none" style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }} data-testid="walk-guide">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold">{t.walkTitle}</h2>
          <button type="button" onClick={onClose} aria-label={t.walkClose} className="nb-hit grid size-10 place-items-center rounded-full bg-white text-lg font-bold shadow ring-1 ring-black/5 active:scale-90">✕</button>
        </div>
        <PathScene shop={shop} deal={deal} />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {km != null && <p className="text-xl font-extrabold tabular-nums" data-testid="walk-dist">{fmtDistT(t, km)}</p>}
          {dir && <p className="text-sm font-semibold text-stone-600">{fillNb(t.walkHead, { dir: t[DIR_KEY[dir]] })}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <NearbyHours hours={shop.hours} />
          {shop.going > 0 && <p className="text-xs font-bold text-emerald-800">{fillNb(t.goingToday, { n: shop.going })}</p>}
          {deal && <TimeChip d={deal} />}
          {!deal && best > 0 && <span className="rounded-md bg-rose-600 px-2 py-0.5 text-xs font-extrabold text-white" data-testid="walk-best">🏷️ {fillNb(t.upTo, { n: best })}</span>}
        </div>
        {shop.landmark && (
          <p className="rounded-2xl bg-amber-50 px-3 py-2.5 text-sm font-semibold break-words text-amber-950 ring-1 ring-amber-200" data-testid="walk-landmark">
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
