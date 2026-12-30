"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import AdPicture from "@/components/AdPicture";
import { useNb } from "@/components/NbLang";
import { countAd } from "@/components/nearbyAdCount";
import { markPaid } from "@/components/nearbyTaste";
import { scrollBehavior } from "@/components/nearbyTap";
import { adsFor } from "@/lib/adsCore";
import { istToday } from "@/lib/dealsCore";
import { fillNb } from "@/lib/nearbyLang";

const ROTATE_MS = 5000;
const CTA = { shop: "adCtaShop", call: "adCtaCall", whatsapp: "adCtaChat", link: "adCtaLink" }; // the button words by where a tap goes
const SEEN_MS = 1000; // a banner counts as seen after it has been at least half on screen for this long
const noScrollbar = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

const count = countAd;

/**
 * Paid banners under the top of the home page: up to three, taking turns. Each has a small "Ad" tag, a fixed shape (so nothing
 * jumps), and stays still for anyone who asked their phone for less motion. A banner meant for one area shows only to a phone
 * whose position is inside it. Nothing is drawn when there are no running ads.
 */
export default function NearbyAds({ ads, generatedAt = 0, loc = null }) {
  const { t, lang } = useNb();
  // The day is judged when the page was built, so the first draw matches the server's; then it moves to the real "today".
  const [today, setToday] = useState(() => istToday(new Date(generatedAt || Date.now())));
  const [broken, setBroken] = useState(() => new Set());
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false); // the customer pressed pause
  const [holding, setHolding] = useState(false); // a finger, mouse or keyboard focus is on the banner
  const track = useRef(null);
  const seen = useRef(new Set());
  const timers = useRef(new Map());
  // When more than three are running they take turns. The first draw uses the page's own time (the same as the server's), then this phone's, fixed
  // for the visit: one saved page is shown to everyone for up to half an hour, and must not show the same three to all of them.
  const [turn, setTurn] = useState(() => generatedAt || Date.now());
  useEffect(() => {
    setToday(istToday());
    setTurn(Date.now());
    const back = () => document.visibilityState === "visible" && setToday(istToday()); // left open past midnight
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);
  const list = useMemo(() => adsFor(ads, { today, loc, now: turn }).filter((a) => !broken.has(a.id)), [ads, today, loc, broken, turn]);
  const many = list.length > 1;
  const key = list.map((a) => a.id).join(",");

  // Which banner is showing follows the scroll position.
  const onScroll = () => {
    const el = track.current;
    if (!el || !el.clientWidth) return;
    setActive(Math.max(0, Math.min(list.length - 1, Math.round(el.scrollLeft / el.clientWidth))));
  };
  const show = (i, smooth = true) => {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: smooth ? scrollBehavior() : "auto" });
    setActive(i);
  };

  // Count a banner as seen once it has been at least half visible for a second (once per banner per visit; the server adds the once-a-day rule).
  useEffect(() => {
    const el = track.current;
    if (!el || !list.length || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = e.target.getAttribute("data-ad");
          if (!id || seen.current.has(id)) continue;
          if (e.isIntersecting && e.intersectionRatio >= 0.5) {
            if (timers.current.has(id)) continue;
            timers.current.set(
              id,
              setTimeout(() => {
                timers.current.delete(id);
                if (document.visibilityState !== "visible") return;
                seen.current.add(id);
                count(id, "view");
              }, SEEN_MS)
            );
          } else if (timers.current.has(id)) {
            clearTimeout(timers.current.get(id));
            timers.current.delete(id);
          }
        }
      },
      { root: null, threshold: [0, 0.5] }
    );
    el.querySelectorAll("[data-ad]").forEach((n) => io.observe(n));
    return () => {
      io.disconnect();
      for (const x of timers.current.values()) clearTimeout(x);
      timers.current.clear();
    };
  }, [key]);

  // Taking turns: every few seconds, unless paused, held, hidden, or the phone asked for less motion.
  useEffect(() => {
    if (!many || paused || holding) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      const el = track.current;
      if (!el || !el.clientWidth) return;
      const now = Math.round(el.scrollLeft / el.clientWidth);
      show((now + 1) % list.length);
    }, ROTATE_MS);
    return () => clearInterval(id);
  }, [many, paused, holding, key]);

  // The list shrank (an ad ended, or its picture failed): stay on a banner that exists.
  useEffect(() => {
    if (active > list.length - 1) show(Math.max(0, list.length - 1), false);
  }, [list.length]);

  if (!list.length) return null;

  const hold = { onPointerEnter: () => setHolding(true), onPointerLeave: () => setHolding(false), onFocus: () => setHolding(true), onBlur: () => setHolding(false), onTouchStart: () => setHolding(true), onTouchEnd: () => setTimeout(() => setHolding(false), 4000) };

  return (
    <section aria-roledescription="carousel" aria-label={t.adRegion} className="mx-auto w-full lg:max-w-4xl" data-testid="ads" {...hold}>
      <div ref={track} onScroll={onScroll} className={`flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-3xl shadow-lg ring-1 ring-stone-200 ${noScrollbar}`}>
        {list.map((a, i) => {
          const inner = (
            <>
              <AdPicture src={a.img[lang] || a.img.en} alt={a.alt} eager={i === 0} onError={() => setBroken((b) => new Set(b).add(a.id))} />
              <span aria-hidden="true" className="pointer-events-none absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-extrabold text-stone-900 shadow-md ring-1 ring-black/5 sm:text-sm">
                {t[CTA[a.kind]] || t.adCtaLink}
                <svg viewBox="0 0 24 24" className="size-3.5 fill-none stroke-current" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5l7 7-7 7" /></svg>
              </span>
            </>
          );
          const common = { "data-ad": a.id, "data-testid": "ad", onClick: () => { count(a.id, "click"); markPaid(a.href?.match(/^\/nearby\/shop\/([a-z0-9-]+)/i)?.[1]); }, className: "block w-full focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-emerald-700" };
          return (
            <div key={a.id} role="group" aria-roledescription="slide" aria-label={`${i + 1} / ${list.length}`} className="relative w-full shrink-0 snap-center">
              {!a.newTab && a.href.startsWith("/") ? (
                <Link prefetch={false} href={a.href} {...common}>{inner}</Link>
              ) : (
                <a href={a.href} {...(a.newTab ? { target: "_blank" } : {})} rel="noopener noreferrer sponsored" {...common}>{inner}</a>
              )}
              <span className="pointer-events-none absolute top-3 left-3 rounded-md bg-black/60 px-2 py-1 text-xs leading-none font-extrabold tracking-wide text-white uppercase backdrop-blur-sm">{t.adTag}</span>
            </div>
          );
        })}
      </div>
      {many && (
        <div className="mt-1 flex items-center justify-center gap-0.5">
          {list.map((a, i) => (
            <button key={a.id} type="button" onClick={() => show(i)} aria-label={fillNb(t.adDot, { n: i + 1, m: list.length })} aria-current={i === active ? "true" : undefined} className="nb-hit grid min-h-8 min-w-8 place-items-center">
              <span className={`block h-1.5 rounded-full transition-all ${i === active ? "w-5 bg-emerald-700" : "w-1.5 bg-stone-300"}`} />
            </button>
          ))}
          <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? t.adPlay : t.adPause} aria-pressed={paused} className="nb-hit ml-1 grid min-h-8 min-w-8 place-items-center rounded-full text-stone-500 hover:text-stone-800">
            <svg viewBox="0 0 24 24" className="size-3.5 fill-current" aria-hidden="true">{paused ? <path d="M7 4v16l13-8z" /> : <path d="M6 4h4v16H6zM14 4h4v16h-4z" />}</svg>
          </button>
        </div>
      )}
    </section>
  );
}
