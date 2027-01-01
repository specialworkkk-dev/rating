"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DealTile } from "@/components/NearbyDeal";
import { useNb } from "@/components/NbLang";
import { clearCount, freshProfile, note, readProfile, see } from "@/components/nearbyTaste";
import { FEED_PAGE, istDayNum, PER_SHOP, rankFeed } from "@/lib/feedCore";
import { fillNb } from "@/lib/nearbyLang";
import { closedNow, sheetShop } from "@/lib/nearbyUi";

// The products two by two, scrolling down. The order is worked out once a visit and then holds still: what has been on screen
// never moves, and going back (from a shop page) shows the same list at the same length.

const KEEP = "nb_feed";
const IDLE_MS = 30 * 60_000; // away for longer than this: a new visit
let visit = null; // kept while the app is open

/** The customer changed where or how far: the next list starts from the top. */
export function restartFeed() {
  if (!visit) return;
  visit.key = null;
  visit.hi = -1;
}

function openVisit() {
  const now = Date.now();
  const day = istDayNum(now);
  if (visit && visit.gen === clearCount() && visit.day === day && now - visit.at < IDLE_MS) {
    visit.at = now;
    return visit;
  }
  let old = null;
  try {
    old = JSON.parse(sessionStorage.getItem(KEEP) || "null");
  } catch {}
  const same = old && old.day === day && now - old.at < IDLE_MS && Array.isArray(old.ids);
  visit = { gen: clearCount(), day, at: now, now, taste: readProfile(), key: same ? old.key : null, ids: same ? old.ids : [], hi: same ? old.hi : -1, shown: same ? old.shown : FEED_PAGE, cards: new Map() };
  return visit;
}

function keepVisit() {
  if (!visit) return;
  visit.at = Date.now();
  try {
    sessionStorage.setItem(KEEP, JSON.stringify({ day: visit.day, at: visit.at, key: visit.key, ids: visit.ids.slice(0, visit.hi + 8), hi: visit.hi, shown: visit.shown }));
  } catch {}
}

/** A card that was on screen and is not in the new list: has its offer ended? (A shop that is missing, or only partly there, says nothing.) */
function ended(card, shops) {
  if (new Date(card.endsAt).getTime() < Date.now()) return true;
  const s = shops.find((x) => x.slug === card.shop.slug);
  return Boolean(s) && !s.cut && !(s.total > s.deals.length) && !s.deals.some((d) => d.id === card.id);
}

/**
 * `shops`: what to show (already searched and filtered). `viewKey`: changes when the customer asks for something else (the list
 * then starts again from the top). `builtAt`: when the page was made, so the first draw is the same as the server's.
 * `match`: the words searched for (the better match first).
 * `openOnly`: only open shops are shown. A card already on screen whose shop closes meanwhile keeps its place, marked as closed.
 * `children`: shown under the last card.
 */
export default function FeedList({ shops, sort, viewKey, filtering, match = "", builtAt, openOnly = false, children }) {
  const { t } = useNb();
  const [v, setV] = useState(() => (typeof window !== "undefined" && visit ? openVisit() : null));
  const [shown, setShown] = useState(() => v?.shown || FEED_PAGE);
  const grid = useRef(null);
  const more = useRef(null);
  const lastKey = useRef(null);

  useEffect(() => {
    if (v) return;
    const opened = openVisit();
    setV(opened);
    setShown(opened.shown);
  }, []);

  const items = useMemo(() => {
    const opts = { sort, cap: filtering ? Infinity : PER_SHOP, mixCategories: !filtering, match }; // a search shows every match
    if (!v) return rankFeed(shops, freshProfile(), { ...opts, now: builtAt || Date.now() });
    const now = new Map();
    for (const s of shops) {
      const shop = sheetShop(s);
      for (const d of s.deals) now.set(d.id, { ...d, shop });
    }
    const same = v.key === viewKey;
    const columns = window.matchMedia("(min-width: 1024px)").matches ? 4 : 2;
    const held = same && v.hi >= 0 ? columns * (Math.floor(v.hi / columns) + 2) : 0; // what has been on screen, and the row after it
    const prefix = [];
    for (const id of v.ids.slice(0, held)) {
      const fresh = now.get(id);
      const old = v.cards.get(id);
      if (fresh) prefix.push(fresh);
      else if (old) prefix.push({ ...old, gone: ended(old, shops) });
    }
    const list = rankFeed(shops, v.taste, { ...opts, now: v.now, prefix });
    if (!same) v.hi = -1;
    v.key = viewKey;
    v.ids = list.map((d) => d.id);
    v.cards = new Map(list.map((d) => [d.id, d]));
    return list;
  }, [v, shops, sort, viewKey, filtering, match]);

  // Something else was asked for: start at the first cards again.
  useEffect(() => {
    if (lastKey.current !== null && lastKey.current !== viewKey) setShown(FEED_PAGE);
    lastKey.current = viewKey;
  }, [viewKey]);
  useEffect(() => {
    if (v) v.shown = shown;
  }, [v, shown]);

  // Which cards have been on screen (they hold their place), and for a second or more (the feed learns what was passed over).
  useEffect(() => {
    if (!v || !grid.current || typeof IntersectionObserver === "undefined") return;
    const timers = new Map();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const i = Number(e.target.dataset.i);
          if (e.isIntersecting && e.intersectionRatio >= 0.5) {
            v.hi = Math.max(v.hi, i);
            for (const n of [10, 30, 60]) if (i + 1 > n) note(`dep${n}`);
            if (!timers.has(e.target)) timers.set(e.target, setTimeout(() => see(e.target.dataset.id), 1000));
          } else {
            clearTimeout(timers.get(e.target));
            timers.delete(e.target);
          }
        }
      },
      { threshold: [0, 0.5] }
    );
    for (const el of grid.current.children) io.observe(el);
    return () => {
      io.disconnect();
      for (const x of timers.values()) clearTimeout(x);
    };
  }, [v, items, shown]);

  useEffect(() => {
    const hidden = () => document.visibilityState === "hidden" && keepVisit();
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      keepVisit();
    };
  }, []);

  const total = items.length;
  useEffect(() => {
    const el = more.current;
    if (!el || shown >= total || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setShown((n) => n + FEED_PAGE), { rootMargin: "900px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [shown, total]);

  return (
    <>
      <div ref={grid} className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4" data-testid="feed">
        {items.slice(0, shown).map((d, i) => (
          // (the padding leaves room for the card's shadow, which content-visibility would otherwise cut off)
          <div key={d.id} data-i={i} data-id={d.id} className={`relative -m-1 flex min-w-0 p-1 [&>article]:min-w-0 ${i >= 8 ? "[contain-intrinsic-size:auto_340px] [content-visibility:auto]" : ""} ${d.gone ? "opacity-60 [&>article]:pointer-events-none" : ""}`}>
            <DealTile d={d} wide from="feed" i={i} />
            {openOnly && !d.gone && closedNow(d.shop) && <span className="pointer-events-none absolute inset-x-3 top-1/3 rounded-lg bg-stone-900/85 px-2 py-1.5 text-center text-xs font-bold text-white" data-testid="closed-meanwhile">{t.hrClosed}</span>}
            {d.gone && <span className="absolute inset-x-3 top-1/3 rounded-lg bg-stone-900/85 px-2 py-1.5 text-center text-xs font-bold text-white">{t.feedEnded}</span>}
          </div>
        ))}
      </div>
      {shown < total ? (
        <div ref={more} className="flex justify-center py-3">
          <button type="button" onClick={() => setShown((n) => n + FEED_PAGE)} className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-stone-700 ring-1 ring-stone-300">
            {fillNb(t.showMoreProducts, { n: total - shown })}
          </button>
        </div>
      ) : (
        children
      )}
    </>
  );
}
