"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CAT_TINT, DealTile, SavedRow } from "@/components/NearbyDeal";
import CountText from "@/components/CountText";
import FeedList, { restartFeed } from "@/components/FeedList";
import { HomeSkeleton, SavedSkeleton } from "@/components/NbSkeleton";
import SuggestList from "@/components/SuggestList";
import { useSuggest } from "@/components/useSuggest";
import { useVoice } from "@/components/useVoice";
import NearbyAds from "@/components/NearbyAds";
import NearbyAlerts from "@/components/NearbyAlerts";
import NearbyHero3D from "@/components/NearbyHero3D";
import OpenNote from "@/components/OpenNote";
import { useNb } from "@/components/NbLang";
import LkHome from "@/components/look/LkHome";
import { fresh, isEco, setEco } from "@/components/nearbyEco";
import { noteOpts, optsAt } from "@/components/nearbyOptsAt";
import { notOlder, optsParam } from "@/lib/nearbyOptsCore";
import { scrollBehavior, visit, who } from "@/components/nearbyTap";
import { HeadingBack, ShopCard, TodaysPick } from "@/components/NearbyParts";
import { useRecent } from "@/components/nearbyRecent";
import { copyOf, keepCopy } from "@/components/nearbySavedCopies";
import { note, noteArrival, setLearning } from "@/components/nearbyTaste";
import { shareOut, useSaved } from "@/components/useNearbySaved";
import { featuredFor } from "@/lib/adsCore";
import { AREA_SIZES, cellCenter, cellKey, cellOf, GLOBAL_SIZE, parseCell, SEARCH_SIZE, searchable, sureKm } from "@/lib/dealsArea";
import { categoryById, distanceKm, istToday } from "@/lib/dealsCore";
import { PER_SHOP } from "@/lib/feedCore";
import { catName, fillNb, fmtAccT, pl } from "@/lib/nearbyLang";
import { liveOnly, packSnapshot, readSnapshot, SNAPSHOT_KEY } from "@/lib/nearbySnapshot";
import { findPlace, keptPlace, ROUGH_M, tellsNothing } from "@/lib/placeCore";
import { shopTier } from "@/lib/nearbyRank";
import { voiceSays } from "@/lib/voiceCore";
import { goneFrom } from "@/lib/recentCore";
import { categoryCounts, closedNow, filterShops, flattenDeals, hiddenClosed, listedShops, MIN_NEAR, pickStrips, SORTS, sortShops, tellsHours, todaysPick, WITHIN_KM, withinKm } from "@/lib/nearbyUi";

const KEY = "nb_loc";
const PLACE_DAYS = 30; // how long the place stays on the phone after the app was last opened
const PLACE_NEW_MS = 5 * 60_000; // a good reading newer than this is not taken again
const PLACE_STALE_MS = 10 * 60_000; // coming back to the app, a place read longer ago than this is read again (they may be somewhere else)
const WITHIN_KEY = "nb_within";
const FAR_KEY = "nb_far";
const WALK_KEY = "nb_walk"; // "0" = the customer turned the 5-minute walk filter off (it is on until they do)
const LIST_LAG = { normal: 5 * 60_000, eco: 13 * 60_000 }; // a list may be this old when it arrives (see listCacheSeconds): it cannot say that something seen since is gone
const PAGE = 10; // shop cards drawn at first, and added each time the customer nears the end of the list
const noScrollbar = "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

function Strip({ title, sub, children, onMore, first = false }) {
  const { t } = useNb();
  return (
    <section aria-label={title} className={`space-y-2.5 ${first ? "" : "[contain-intrinsic-size:auto_400px] [content-visibility:auto]"}`}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h2 className="nb-t-title">{title}</h2>
          {sub && <p className="nb-t-meta lg:text-sm">{sub}</p>}
        </div>
        {onMore && (
          <button type="button" onClick={onMore} className="nb-hit shrink-0 rounded-full bg-emerald-50 px-3.5 py-1.5 text-sm font-extrabold text-emerald-800 ring-1 ring-emerald-200 transition hover:bg-emerald-100 active:opacity-70">
            {t.seeAll}
          </button>
        )}
      </div>
      <div className={`-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 lg:mx-0 lg:grid lg:grid-cols-5 lg:gap-4 lg:overflow-visible lg:px-0 lg:[&>*:nth-child(n+6)]:hidden ${noScrollbar}`}>{children}</div>
    </section>
  );
}

function Highlight({ emoji, title, sub, tone, onClick, i = 0, fromZero = false }) {
  return (
    <button type="button" onClick={onClick} className={`nb-shine relative w-40 shrink-0 snap-start overflow-hidden rounded-[var(--nb-r-card)] p-3.5 text-left text-white shadow-[var(--nb-sh-2)] ring-1 ring-white/20 transition hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.97] lg:w-auto lg:p-5 ${tone}`}>
      <span className="nb-float absolute -top-3 -right-2 text-6xl opacity-30" aria-hidden="true" style={{ "--d": `${-i * 0.8}s` }}>{emoji}</span>
      <span className="grid size-10 place-items-center rounded-xl bg-white/20 text-2xl" aria-hidden="true">{emoji}</span>
      <span className="mt-2 block text-base leading-tight font-extrabold lg:text-xl"><CountText text={title} fromZero={fromZero} /></span>
      <span className="flex items-center justify-between text-xs opacity-90 lg:text-sm">{sub}<span aria-hidden="true" className="text-base font-black">→</span></span>
    </button>
  );
}

/** A line icon for the bottom bar. */
function NavIcon({ name }) {
  const p = {
    home: <path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>,
    saved: <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 5 6.3 5c2 0 3.5 1 4.2 2.2h3C14.2 6 15.7 5 17.7 5 21 5 23.1 8.4 21.6 11.8 19.5 16.4 12 21 12 21z" />,
    share: <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13" />,
  }[name];
  return <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p}</svg>;
}

const chip = (on) => `nb-pill shrink-0 min-h-10 px-4 py-2 ring-1 transition active:scale-95 ${on ? "bg-emerald-800 text-white ring-emerald-800 shadow-md" : "bg-white text-stone-700 ring-stone-300 hover:bg-stone-50 hover:ring-emerald-500"}`;

// What the customer was looking at, kept while the app is open. Coming back with the phone's Back button (from a shop page)
// shows the same search, filters and length of list, so their place is still there. A tap on "Home" starts fresh.
let kept = null;
let wentBackAt = 0;
if (typeof window !== "undefined") window.addEventListener("popstate", () => (wentBackAt = location.pathname === "/nearby" ? Date.now() : 0)); // (closing a product on a shop page is a step back too, but not to here)

/** The shops whose offers are still on (the very same list when none has ended, so nothing is drawn again). */
const stillOn = (cur) => {
  const l = cur ? liveOnly(cur) : cur;
  return l && l.length === cur.length && l.every((x, i) => x === cur[i]) ? cur : l;
};
/** The same for the paid places at the top, which bring their own card. */
const paidOn = (cur) => {
  const l = (cur || []).flatMap((f) => {
    if (!f.shop) return [f];
    const [shop] = liveOnly([f.shop]);
    return shop ? [shop === f.shop ? f : { ...f, shop }] : [];
  });
  return cur && l.length === cur.length && l.every((x, i) => x === cur[i]) ? cur : l;
};
const LAST_SIZE = AREA_SIZES[AREA_SIZES.length - 1];
const SURE_KM = 1; // around the customer, every shop at least this near must be in the list (the 5-minute walk is well inside it)
const withShops = (x, shops) => (shops === x.shops ? x : { ...x, shops });

/**
 * The customer app. The list is the same for everyone (so it is shared and fast); sorting by distance, searching,
 * filters and saved products all happen here, on the phone, so a customer's position and favourites never leave it.
 */
export default function NearbyApp({ initialShops = null, initialAds = null, initialFeatured = null, generatedAt = 0, initialEco = false, initialFeed = false, initialVoice = false, initialSuggest = false, initialOpenNow = false, optsSince = 0, partial = false }) {
  const { t, lang, look } = useNb();
  // The list that came with the page, judged at the moment the page was built (not "now"), so the phone draws exactly what the server drew.
  // A page that is older than 2 minutes (15 in economy mode) then asks for a fresh list (below), which drops any offer that has ended since.
  const seed = useMemo(() => {
    const live = initialShops ? liveOnly(initialShops, generatedAt || Date.now()) : null;
    return live && live.length ? live : null;
  }, [initialShops, generatedAt]);
  const [was] = useState(() => (kept && Date.now() - wentBackAt < 10_000 && Date.now() - kept.at < 30 * 60_000 ? kept : null));
  const [shops, setShops] = useState(was?.shops ?? seed); // null until the answer arrives (already filled when the page came with the list)
  const [area, setArea] = useState(was?.area ?? null); // the shops around the customer's square: { key, n, shops, full } (full: it was cut at n shops; replaces the city-wide list once known)
  const [found, setFound] = useState(was?.found ?? null); // a search over every shop, from the server: { key, shops, fixed } (fixed: the words it looked for instead, when those typed looked like a mistake)
  const [moreBusy, setMoreBusy] = useState(false);
  const [ads, setAds] = useState(was?.ads ?? (initialAds || [])); // paid banners (none unless the admin runs a campaign)
  const [featured, setFeatured] = useState(was?.featured ?? (initialFeatured || [])); // shops that paid to be shown first (none unless a shop bought a "Featured shop" boost)
  const [turnAt, setTurnAt] = useState(() => was?.turnAt ?? (generatedAt || Date.now())); // whose turn it is among them (see "picks" below)
  useEffect(() => {
    if (!was) setTurnAt(Date.now());
  }, []);
  const [failed, setFailed] = useState(false);
  const [loc, setLoc] = useState(was?.loc ?? null); // { lat, lng, acc (metres), at, now: read in this visit, so its accuracy may be shown }
  const [q, setQ] = useState(was?.q ?? "");
  const [category, setCategory] = useState(was?.category ?? "");
  const [under, setUnder] = useState(was?.under ?? null); // rupees, or null
  const [walk, setWalk] = useState(was?.walk ?? true); // "Within 5 min walk": on by default, so a customer sees only the few shops close enough to actually go to
  const [within, setWithin] = useState(was?.within ?? false); // "Within 10 km": only shops that near (off unless the customer turns it on; remembered on the phone)
  const [sortKey, setSortKey] = useState(was?.sortKey ?? null); // null = the best default for now
  const [tab, setTab] = useState(was?.tab ?? "home"); // home | saved
  const [shown, setShown] = useState(was?.shown ?? PAGE); // how many shop cards are drawn; more are added as the customer scrolls
  // The products feed (only while the admin has it on): products two by two, scrolling down, in an order that learns on the phone.
  // The switches as they were last time count only when the page itself does not know of a later change.
  const on = was && notOlder(was.optsAt, optsSince) ? was : null;
  const switchesAt = useRef(on ? on.optsAt : optsSince); // the admin's latest change that the four switches below know of
  const [feed, setFeed] = useState(on?.feed ?? initialFeed);
  const [voiceOn, setVoiceOn] = useState(on?.voiceOn ?? initialVoice); // the microphone in the search box (only while the admin has it on)
  const [suggestOn, setSuggestOn] = useState(on?.suggestOn ?? initialSuggest); // suggestions while typing (only while the admin has them on)
  const [openOn, setOpenOn] = useState(on?.openOn ?? initialOpenNow); // the "Open now" button (only while the admin has it on)
  const [openNow, setOpenNow] = useState((openOn && was?.openNow) ?? false); // pressed: only shops open at this moment (kept for this visit only)
  const [clock, setClock] = useState(0);
  const onlyOpen = openOn && openNow;
  const feedRef = useRef(feed); // for the code that runs from the first effect
  const moreRef = useRef(null);
  // A search or an area that could not be fetched is said, with a button to try again, never passed off as "nothing there".
  const [searchFail, setSearchFail] = useState(""); // the search key that failed
  const [searchTry, setSearchTry] = useState(0);
  const [areaFail, setAreaFail] = useState(""); // the square whose shops could not be fetched
  const [status, setStatus] = useState("idle"); // idle | locating | denied | error
  const saved = useSaved();
  const searchRef = useRef(null);
  const listRef = useRef(null);
  const loadedAt = useRef(generatedAt);
  const late = useRef(!seed); // no list came with the page: the numbers appear after it opens, so they count up from zero
  const locAsk = useRef(0); // the latest "where am I": an answer that arrives after "Stop" is ignored
  const finding = useRef(null); // the search for the place that is going on: { quiet, stop }
  const day = useRef(""); // the day the screen belongs to
  const broken = useRef(false); // something on screen could not be fetched
  const reqId = useRef(0); // only the newest request may fill the screen, so a slow older one can't overwrite it
  const listAt = useRef(was?.listAt ?? generatedAt); // when the city-wide list on screen arrived (loadedAt is when one was last asked for)
  const whole = useRef(was?.whole ?? (Boolean(seed) && !partial)); // the list is the server's own and whole (not the copy kept on the phone, which may be cut short)
  const full = useRef(was?.full ?? (initialShops?.length || 0) >= GLOBAL_SIZE); // as it arrived, the city-wide list was cut at its limit: there are more shops (offers that end later make it shorter, not whole)

  // The list's answer says whether the feed and the microphone are on (the page may be an older copy).
  // An answer made before the latest change this app knows of is not believed: a button must never go and come back.
  const takeFeed = (json) => {
    if (!notOlder(json.at, switchesAt.current)) return;
    if (Number.isFinite(json.at)) switchesAt.current = json.at;
    noteOpts(json.at);
    if (typeof json.voice === "boolean") setVoiceOn(json.voice);
    if (typeof json.suggest === "boolean") setSuggestOn(json.suggest);
    if (typeof json.openNow === "boolean") {
      setOpenOn(json.openNow);
      if (!json.openNow) setOpenNow(false); // should it be switched on again later, it must not be pressed by itself
    }
    if (typeof json.feed !== "boolean") return;
    feedRef.current = json.feed;
    setFeed(json.feed);
    setLearning(json.feed);
  };

  // Offers that ended while the app was away leave the screen at once, whatever the internet does.
  const dropEnded = () => {
    setShops(stillOn);
    setArea((a) => (a ? withShops(a, stillOn(a.shops)) : a));
    setFound((f) => (f ? withShops(f, stillOn(f.shops)) : f));
    setFeatured(paidOn);
  };
  const reloadAll = () => {
    setSearchTry((n) => n + 1); // a search or product type on screen is asked for again too
    return Promise.all([load(), areaRef.current.ck ? loadArea(areaRef.current.ck, areaRef.current.n, true) : null]);
  };

  // An installed app can stay open for days and keep running the version it was opened with. When the list's answer comes from a newer
  // version, the app opens itself again as the customer comes back to it: only on the plain home list (nothing typed, chosen or open), and
  // once per version, so it can never go round in circles.
  const newer = useRef("");
  const openNewer = () => {
    const v = newer.current;
    if (!v || !kept || kept.tab !== "home" || kept.q || kept.category || kept.under != null || kept.openNow || document.querySelector('[role="dialog"]')) return false;
    try {
      if (sessionStorage.getItem("nb_build") === v) return false;
      sessionStorage.setItem("nb_build", v);
    } catch {
      return false;
    }
    location.reload();
    return true;
  };

  async function load() {
    const mine = ++reqId.current;
    setFailed(false);
    try {
      // The page already started this request while the app was still downloading (see components/NearbyHome.jsx).
      const early = window.__nbEarly;
      window.__nbEarly = null;
      const json = (early && (await early)) || (await fetch(`/api/nearby${optsParam(optsAt())}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad")))));
      if (!Array.isArray(json?.shops)) throw new Error("bad");
      if (typeof json.eco === "boolean") setEco(json.eco);
      if (json.v) newer.current = json.v === process.env.NEXT_PUBLIC_BUILD_ID ? "" : json.v;
      if (mine !== reqId.current) return;
      takeFeed(json);
      setShops(json.shops);
      whole.current = true;
      full.current = json.shops.length >= GLOBAL_SIZE;
      if (Array.isArray(json.ads)) setAds(json.ads);
      if (Array.isArray(json.featured) && !areaRef.current.ck) setFeatured(json.featured); // once the customer's square is known, its own answer (which has the nearby ones too) decides
      loadedAt.current = listAt.current = Date.now();
      try {
        const text = packSnapshot(json.shops, Date.now(), { shorten: Boolean(json.feed) });
        if (text) localStorage.setItem(SNAPSHOT_KEY, text);
        else localStorage.removeItem(SNAPSHOT_KEY);
      } catch {}
    } catch {
      if (mine === reqId.current) setFailed(true);
    }
  }

  // The page itself was fetched again (components/look/LkMark.jsx) and knows of a later change.
  useEffect(() => {
    if (optsSince > switchesAt.current) takeFeed({ at: optsSince, feed: initialFeed, voice: initialVoice, suggest: initialSuggest, openNow: initialOpenNow });
    else noteOpts(optsSince);
  }, [optsSince]);

  useEffect(() => {
    setEco(initialEco); // the page says whether economy mode is on; the phone keeps it for next time
    setLearning(feed);
    day.current = istToday();
    // A slow phone: words typed before the app was ready are in the box already, and must not be wiped.
    const typed = searchRef.current?.value;
    if (typed && !was) setQ((cur) => cur || typed);
    // Open filled with what the customer saw last time; the fresh list replaces it a moment later.
    try {
      const old = readSnapshot(localStorage.getItem(SNAPSHOT_KEY));
      if (old && !seed && !was) full.current = old.length >= GLOBAL_SIZE;
      if (old) setShops((cur) => cur ?? old);
    } catch {}
    // A page that came with the list needs a fresh copy only if it was built a while ago; then it asks once the phone is idle.
    if (!seed) load();
    else {
      try {
        const text = partial ? null : packSnapshot(seed, Date.now(), { shorten: initialFeed }); // a page that carries only the first shops is not what the phone should keep for next time
        if (text) localStorage.setItem(SNAPSHOT_KEY, text);
      } catch {}
      // Drop any offer that ended since the page was built (only after drawing, so the first draw matches the server's).
      setShops(stillOn);
      setFeatured(paidOn);
      // Economy mode keeps a page for longer before it asks again (2 minutes normally; see lib/economyCore.js).
      // ("partial": the page carried only the first shops, so the rest are asked for right away, as soon as the phone is idle.)
      // (Either way round: a phone whose clock is slow must not take a half-hour-old page for a new one.)
      if (partial || Math.abs(Date.now() - generatedAt) > fresh("page")) (window.requestIdleCallback || ((f) => setTimeout(f, 400)))(load);
    }
    try {
      setWithin(localStorage.getItem(WITHIN_KEY) === "1");
      setWalk(localStorage.getItem(WALK_KEY) !== "0" && sessionStorage.getItem(FAR_KEY) !== "1"); // "Show farther shops" lasts for the visit
    } catch {}
    // They asked for shops near them before: don't ask again. The place kept on the phone is used straight away, and if the phone
    // already allows location it is brought up to date quietly (no question is ever shown here; see rememberedPlace below).
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && Number.isFinite(s.lat) && Number.isFinite(s.lng)) rememberedPlace(s);
      else if (s) localStorage.removeItem(KEY);
    } catch {}
    if (!was && new URLSearchParams(location.search).get("tab") === "saved") setTab("saved");
    const back = () => {
      if (document.visibilityState !== "visible") return;
      // Left open past midnight: it is a new day's visit, with its own count, banners and order of products.
      if (day.current !== istToday()) {
        day.current = istToday();
        visit();
        setTurnAt(Date.now());
        restartFeed();
        if (!document.querySelector('[role="dialog"]')) window.scrollTo(0, 0);
      }
      // Nothing left on screen once ended offers go (also a phone whose date is wrong): ask for the list at once.
      const had = kept?.area?.shops ?? kept?.shops;
      const allEnded = Boolean(had?.length) && !liveOnly(had).length;
      dropEnded();
      freshPlace();
      if (!allEnded && Date.now() - loadedAt.current <= fresh("back")) return;
      const cameBack = (loadedAt.current = Date.now());
      reloadAll().then(() => Date.now() - cameBack < 3000 && openNewer()); // later than that they are already looking: next time
    };
    document.addEventListener("visibilitychange", back);
    // The internet is back: fetch again what could not be fetched.
    const online = () => broken.current && reloadAll();
    window.addEventListener("online", online);
    // Pull down to refresh (installed app): fetch the list again, and the customer's square if one is known.
    const refresh = (e) => {
      e.detail.handled = true;
      loadedAt.current = Date.now();
      dropEnded();
      e.detail.promise = reloadAll();
    };
    window.addEventListener("nb-refresh", refresh);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("nb-refresh", refresh);
      window.removeEventListener("online", online);
      wentBackAt = 0; // leaving: only a step back made after this brings the same list again
    };
  }, []);

  // Which shops are on screen: the search results from the server, else the shops around the customer, else the city-wide list.
  const ck = loc ? (() => { const c = cellOf(loc.lat, loc.lng); return c ? cellKey(c) : ""; })() : "";
  // A price limit is asked of the server whenever it is asked about anything else (else the limit would be applied to the first
  // SEARCH_SIZE shops only), and with the feed on, where the list carries only some of a shop's products.
  const askUnder = feed || category || searchable(q) ? under : null;
  const searchKey = searchable(q) || category || askUnder != null ? `${searchable(q) ? q.trim().toLowerCase() : ""}|${category}|${ck}${askUnder != null ? `|${askUnder}` : ""}` : "";
  const areaNow = area && area.key === ck ? area : null;
  const base = areaNow ? areaNow.shops : shops;
  const source = searchKey && found && found.key === searchKey ? found.shops : base;
  const fixed = searchKey && found?.key === searchKey ? found.fixed || "" : "";
  const words = fixed || q; // what the list is narrowed to
  const areaRef = useRef({ ck: "", n: AREA_SIZES[0] });
  areaRef.current = { ck, n: areaNow ? areaNow.n : AREA_SIZES[0] };

  // The customer's square is known: fetch the shops around it (one shared, cached copy per square). Empty (no shops anywhere near) keeps the city-wide list.
  async function loadArea(key, n, quiet = false) {
    try {
      if (!quiet) setMoreBusy(n > AREA_SIZES[0]);
      const json = await fetch(`/api/nearby?c=${key}${n > AREA_SIZES[0] ? `&n=${n}` : ""}${optsParam(optsAt(), "&")}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad"))));
      if (areaRef.current.ck !== key) return; // the customer moved on
      if (typeof json.eco === "boolean") setEco(json.eco);
      takeFeed(json);
      if (Array.isArray(json.ads)) setAds(json.ads);
      if (Array.isArray(json.featured)) setFeatured(json.featured);
      setArea(Array.isArray(json.shops) && json.shops.length ? { key, n, shops: json.shops, full: json.shops.length >= n, at: Date.now() } : null);
      setAreaFail("");
    } catch {
      if (areaRef.current.ck === key) setAreaFail(key); // keep what is on screen, and say the shops around could not be fetched
    } finally {
      setMoreBusy(false);
    }
  }
  useEffect(() => {
    if (!ck) return setArea(null);
    loadArea(ck, areaRef.current.n, true); // (the same length as before when coming back to the screen)
  }, [ck]);
  // The list holds the shops nearest to the middle of the square. Where shops are packed, one right beside a customer near its edge could be
  // missing from the first ones: then the longer list is fetched by itself.
  const sure = useMemo(() => (areaNow?.full && loc ? sureKm(areaNow.shops, cellCenter(parseCell(ck)), loc) : Infinity), [areaNow, loc, ck]);
  const tooShort = sure < SURE_KM && areaNow.n < LAST_SIZE;
  useEffect(() => {
    if (tooShort) loadArea(ck, LAST_SIZE, true);
  }, [tooShort, ck]);

  // A search or product type: ask the server, which looks through every shop (the phone's own list is only the shops around). Typing waits a moment.
  useEffect(() => {
    setSearchFail("");
    if (!searchKey) return setFound(null);
    const ctl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const qs = new URLSearchParams();
        if (searchable(q)) qs.set("q", q.trim());
        if (category) qs.set("cat", category);
        if (askUnder != null) qs.set("u", String(askUnder));
        if (ck) qs.set("c", ck);
        // The phone's anonymous id goes along in a header (never in the address), so that one phone's searches are not held against the many others on the same mobile network.
        const id = who();
        const json = await fetch(`/api/nearby?${qs}`, { signal: ctl.signal, headers: id ? { "x-nb-id": id } : {} }).then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad"))));
        if (!Array.isArray(json.shops)) throw new Error("bad");
        setFound({ key: searchKey, shops: json.shops, fixed: typeof json.fixed === "string" ? json.fixed : "" });
        if (!json.shops.length && searchable(q)) note("search_none"); // the words themselves are not counted anywhere
      } catch {
        if (!ctl.signal.aborted) setSearchFail(searchKey); // the phone's own list still answers (below)
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  }, [searchKey, searchTry]);
  const searching = Boolean(searchKey) && found?.key !== searchKey && searchFail !== searchKey;
  broken.current = failed || Boolean(searchKey && searchFail === searchKey) || Boolean(ck && areaFail === ck);

  // How exact the place is, said under "nearest first" (not while still looking, and not for a place remembered from before).
  const rough = loc?.acc > ROUGH_M;
  const accuracy = loc?.now && Number.isFinite(loc.acc) && status !== "locating" ? { rough, text: fillNb(rough ? t.locRough : t.locAcc, { d: fmtAccT(t, loc.acc) }) } : null;
  const limited = within && Boolean(loc); // the 10 km limit only means something once the phone's position is known
  const filtering = Boolean(q.trim() || category || under != null);
  const withKm = useMemo(() => (source ? source.map((s) => ({ ...s, distanceKm: loc ? Math.round(distanceKm(loc, s) * 100) / 100 : null })) : null), [source, loc]);
  // Few choices beat many: with enough shops a 5-minute walk away, show only those (never when searching, and never leaving an
  // empty screen). The rule is in lib/nearbyUi.js, with its tests.
  // "Open now": the shops closed at this moment are taken out first, so every limit, strip and count below is about the open ones. Looked at again
  // every half minute and on coming back to the app; the list is only made again when a shop has really opened or closed.
  useEffect(() => {
    if (!onlyOpen) return;
    const tick = () => document.visibilityState === "visible" && setClock(Date.now());
    const id = setInterval(tick, 30_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [onlyOpen]);
  const closedKey = useMemo(() => {
    const now = new Date();
    return onlyOpen && withKm ? withKm.filter((s) => closedNow(s, now)).map((s) => s.slug).join("|") : "";
  }, [withKm, onlyOpen, clock]);
  const [openShops, closedShops] = useMemo(() => {
    if (!closedKey || !withKm) return [withKm, []];
    const shut = new Set(closedKey.split("|"));
    return [withKm.filter((s) => !shut.has(s.slug)), withKm.filter((s) => shut.has(s.slug))];
  }, [withKm, closedKey]);
  const near = useMemo(() => listedShops(openShops, { loc, walk, within, filtering }), [openShops, loc, walk, within, filtering]);
  const { walkShops, walkApplied, fartherHidden } = near;
  const withDistance = withKm ? near.list : null;
  const recent = useRecent(); // shops the customer set off to in the last day (kept on the phone)
  const todayPick = useMemo(() => (withKm && loc && !filtering ? todaysPick(withKm) : null), [withKm, loc, filtering]);
  // "rec" = daily essentials first, then nearer, then the bigger discount (in the feed: its own order, see lib/feedCore.js).
  const sort = sortKey && (sortKey !== "near" || loc) ? sortKey : "rec";
  const result = useMemo(() => (withDistance ? sortShops(filterShops(withDistance, { q: words, category, under }), sort, words) : null), [withDistance, words, category, under, sort]);
  const closedHidden = useMemo(() => hiddenClosed(closedShops, { loc, within, fartherHidden, q: words, category, under }), [closedShops, loc, within, fartherHidden, words, category, under]);
  const openChip = openOn && (openNow || Boolean(base?.some((s) => tellsHours(s)) || source?.some((s) => tellsHours(s)))); // with no opening hours anywhere the button could do nothing
  const strips = useMemo(() => (withDistance ? pickStrips(withDistance) : null), [withDistance]);
  // Saved products and the category tiles come from the whole list around the customer: a filter or a search must not make a saved
  // product "disappear", or remove the other categories the moment one is chosen.
  const everyShop = useMemo(() => (base ? base.map((s) => ({ ...s, distanceKm: loc ? Math.round(distanceKm(loc, s) * 100) / 100 : null })) : null), [base, loc]);
  const cats = useMemo(() => (everyShop ? categoryCounts(limited ? withinKm(everyShop, WITHIN_KM) : everyShop) : []), [everyShop, limited]);
  const allDeals = useMemo(() => (withDistance ? flattenDeals(withDistance) : []), [withDistance]);
  // The lists that can say a product is really gone (lib/recentCore.js): the server's own, each with the time it speaks for. The city-wide one
  // holds every shop when it has fewer than it could carry; the area one never does (it only looks so far around the customer).
  const proof = useMemo(() => {
    const lag = isEco() ? LIST_LAG.eco : LIST_LAG.normal;
    const lists = [];
    if (areaNow) lists.push({ shops: areaNow.shops, at: areaNow.at - lag, every: false });
    if (shops && whole.current) lists.push({ shops, at: listAt.current - lag, every: !full.current });
    return lists;
  }, [shops, areaNow]);
  const savedDeals = useMemo(() => {
    const every = [...flattenDeals(everyShop || []), ...allDeals]; // allDeals too: something saved from a search result farther away
    // The list may not have a saved product's shop at all (it holds the shops around), or, with the feed on, only some of a shop's
    // products: then the product is shown from the copy kept on the phone, unless a list newer than the copy proves it is really gone.
    const copy = (id) => {
      const c = copyOf(id);
      if (!c || goneFrom(proof, c.shop.slug, id, c.at)) return null;
      return { ...c, shop: { ...c.shop, distanceKm: loc && Number.isFinite(c.shop.lat) ? Math.round(distanceKm(loc, c.shop) * 100) / 100 : null } };
    };
    return saved.ids.map((id) => every.find((d) => d.id === id) || copy(id)).filter(Boolean);
  }, [saved.ids, everyShop, allDeals, loc, proof]);
  // Keep a copy of each saved product the list carries (also while the feed is off), so it stays in Saved once the list carries fewer.
  useEffect(() => {
    if (!saved.ids.length) return;
    const wanted = new Set(saved.ids);
    for (const d of [...flattenDeals(everyShop || []), ...allDeals]) if (wanted.has(d.id)) keepCopy(d, d.shop);
  }, [saved.ids, everyShop, allDeals]);
  const productCount = result ? result.reduce((n, s) => n + s.deals.length, 0) : 0;

  // A new search, filter or order starts the list again from its first shops (not merely coming back to the screen).
  const asked = `${q}|${category}|${under}|${sortKey}${onlyOpen ? "|open" : ""}`;
  const lastAsked = useRef(asked);
  useEffect(() => {
    if (lastAsked.current !== asked) setShown(PAGE);
    lastAsked.current = asked;
  }, [asked]);
  useEffect(() => {
    kept = { at: Date.now(), shops, area, found, loc, q, category, under, walk, within, sortKey, tab, shown, feed, voiceOn, suggestOn, openOn, openNow, optsAt: switchesAt.current, ads, featured, turnAt, listAt: listAt.current, whole: whole.current, full: full.current };
  }, [shops, area, found, loc, q, category, under, walk, within, sortKey, tab, shown, feed, voiceOn, suggestOn, openOn, openNow, ads, featured, turnAt]);
  const total = result ? result.length : 0;
  useEffect(() => {
    const el = moreRef.current;
    if (!el || shown >= total || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setShown((n) => n + PAGE), { rootMargin: "900px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [shown, total, tab, feed]);

  // Anonymous totals for the admin's Behaviour page (nothing while the feed is off; each code once a day).
  useEffect(() => {
    if (!feed) return;
    noteArrival();
    if (loc) note("loc_on");
  }, [feed, loc]);

  /** Keep a copy of the place on the phone (about 10 m). `at` is when it was really read, `seen` when the app last used it. */
  function savePlace(where, at = Date.now()) {
    try {
      localStorage.setItem(KEY, JSON.stringify(keptPlace(where, at, Date.now())));
    } catch {}
  }

  /** Start looking for the phone's place (only one search at a time). `quiet`: the customer did not ask for it. */
  function startLooking(quiet, { onFirst, onDone, onFail, ...how }) {
    finding.current?.stop?.();
    const me = { quiet };
    finding.current = me;
    const over = (then) => (x) => {
      if (finding.current === me) finding.current = null;
      then?.(x);
    };
    me.stop = findPlace(navigator.geolocation, { ...how, onFirst, onDone: over(onDone), onFail: over(onFail) });
  }
  const stopLooking = () => {
    locAsk.current++;
    finding.current?.stop?.();
    finding.current = null;
  };
  useEffect(() => stopLooking, []); // leaving the screen: the GPS goes off

  /**
   * Bring the place up to date without asking anything (only if the phone already allows it). `s`: the place kept on the phone;
   * `known`: it is in use on the screen. `onNo`: location is not allowed.
   */
  function quietPlace(s, known, onNo = () => {}) {
    if (!navigator.permissions?.query || !navigator.geolocation) return onNo();
    const asked = locAsk.current;
    navigator.permissions.query({ name: "geolocation" }).then((p) => {
      if (asked !== locAsk.current) return; // they tapped "Stop" or "Update" meanwhile, or left
      if (p.state !== "granted") return onNo(); // asking would show the phone's question: only their own tap does that
      if (finding.current) return; // already looking
      startLooking(true, {
        goodM: 30,
        waitMs: 6000,
        onDone: (r) => {
          if (asked !== locAsk.current || !localStorage.getItem(KEY)) return;
          const where = { lat: r.lat, lng: r.lng, acc: r.acc, at: Date.now(), now: true };
          if (!known) {
            savePlace(where);
            return drawPlace(where);
          }
          // Compared with the place the screen is drawn for (not the last reading, or a slow walk would never add up).
          const on = kept?.loc || s;
          const km = distanceKm(on, where);
          const nothingNew = tellsNothing(on, where, km * 1000);
          savePlace(nothingNew ? { ...on, held: true } : where);
          // The list moves only when they have really moved (the distances are shown in steps of 50 m), and more so once they are
          // scrolling through it, so it does not reshuffle under their finger.
          // (A place known only roughly is always put right, or the screen would go on calling it rough.)
          if (nothingNew || (km <= (window.scrollY > 600 ? 0.2 : 0.05) && !(on.acc > ROUGH_M))) return Date.now() - on.at > 86400e3 && setLoc((cur) => cur && { ...cur, at: where.at });
          setLoc(where);
          if (km > 2) restartFeed();
        },
      });
    }, onNo);
  }

  function drawPlace(where) {
    setLoc(where);
    if (!feedRef.current) setSortKey((k) => k ?? "near"); // nearest first again
  }

  /** The place kept on the phone: used straight away for 30 days after the last visit, then brought up to date quietly. */
  function rememberedPlace(s) {
    const inUse = Date.now() - (s.seen || s.at) < PLACE_DAYS * 86400e3;
    const justRead = Math.abs(Date.now() - s.at) < PLACE_NEW_MS && (s.acc ?? ROUGH_M) <= ROUGH_M;
    if (inUse) {
      drawPlace(was?.loc || { lat: s.lat, lng: s.lng, acc: s.acc, at: s.at, held: s.held, now: justRead && s.acc != null && !s.held });
      savePlace(s, s.at); // used today, so it stays for another month; the reading itself is not made any newer
      if (justRead) return;
    }
    quietPlace(s, inUse, () => !inUse && localStorage.removeItem(KEY));
  }

  /** Back in the app after a while: if location is already allowed, look again quietly (they may be in another part of town). */
  function freshPlace() {
    let s = null;
    try {
      s = JSON.parse(localStorage.getItem(KEY) || "null");
    } catch {}
    if (!s || !(Date.now() - s.at > PLACE_STALE_MS)) return;
    if (!finding.current) setLoc((cur) => (cur?.now ? { ...cur, now: false } : cur)); // how exact it was then says nothing about now
    quietPlace(s, true);
  }

  /** The customer tapped the location button: a quick answer first, put right a few seconds later by the GPS. */
  function locate() {
    if (!navigator.geolocation) return setStatus("error");
    stopLooking();
    setStatus("locating");
    let drawn = null; // the place the screen is drawn for, once something has been decided
    let sorted = false;
    const before = sortKey;
    const put = (r) => {
      const where = { lat: r.lat, lng: r.lng, acc: r.acc, at: Date.now(), now: true };
      savePlace(where);
      setLoc(where);
      // "shops near me" means nearest first (the feed has nearness in its own order), unless they chose another order while waiting.
      if (!sorted && !feedRef.current) setSortKey((k) => (k === before ? "near" : k));
      sorted = true;
      // Put right later: the feed starts again only for a real change, and not under the finger of someone already scrolling through it.
      if (!drawn || distanceKm(drawn, where) > (window.scrollY > 600 ? 2 : 0.2)) restartFeed();
      drawn = where;
    };
    startLooking(false, {
      onFirst: (r) => {
        // "Update" with a good place on the screen: wait for the exact answer rather than jump to a rough one and back.
        if (!loc || !tellsNothing(loc, r, distanceKm(loc, r) * 1000)) put(r);
        else drawn = loc;
      },
      onDone: (r) => {
        put(r);
        setStatus("idle");
      },
      onFail: (code) => setStatus(code === 1 ? "denied" : "error"),
    });
  }

  function toggleWithin() {
    restartFeed();
    setWithin((v) => {
      try {
        localStorage.setItem(WITHIN_KEY, v ? "0" : "1");
      } catch {}
      return !v;
    });
  }

  function showFarther() {
    setWalk(false); // not restartFeed(): the farther shops are added below what the customer has seen
    try {
      sessionStorage.setItem(FAR_KEY, "1");
    } catch {}
  }

  function toggleWalk() {
    restartFeed();
    try {
      sessionStorage.removeItem(FAR_KEY);
    } catch {}
    setWalk((v) => {
      try {
        localStorage.setItem(WALK_KEY, v ? "0" : "1");
      } catch {}
      return !v;
    });
  }

  function forget() {
    stopLooking();
    setStatus("idle");
    try {
      localStorage.removeItem(KEY);
    } catch {}
    setLoc(null);
    setSortKey((k) => (k === "near" ? null : k));
    restartFeed();
  }

  const toList = () => setTimeout(() => listRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: "start" }), 50);
  const searchFor = (text) => {
    setQ(text);
    setTab("home");
    toList();
  };
  const voice = useVoice({
    on: voiceOn,
    lang,
    q,
    onText: (said) => searchFor(said),
  });
  const sug = useSuggest({ on: suggestOn && !voice.state, q, lists: [base, found?.shops], category, under, onPick: (text) => searchFor(text) });
  const pick = (key) => () => {
    setSortKey(key);
    toList();
  };
  const clearAll = () => {
    setQ("");
    setCategory("");
    setUnder(null);
    setOpenNow(false);
  };
  const go = (t) => {
    setTab(t);
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  };

  const sortChips = Object.entries(SORTS).filter(([k, v]) => !v.needsLocation || loc);

  // (when the answer from every shop arrives, a search starts from its top: the phone's own list, shown until then, may not hold the best match)
  const viewKey = `${sort}|${q.trim().toLowerCase()}|${category}|${under ?? ""}${searchable(q) && found?.key === searchKey ? "|all" : ""}${onlyOpen ? "|open" : ""}`;
  const moreShops = areaNow && !searchKey && !fartherHidden && areaNow.full && areaNow.n < LAST_SIZE;
  const moreShopsButton = moreShops && (
    <div className="flex justify-center py-3">
      <button type="button" disabled={moreBusy} onClick={() => loadArea(ck, LAST_SIZE)} className="rounded-full bg-emerald-700 px-6 py-3 text-sm font-extrabold text-white shadow-sm active:scale-95 disabled:opacity-60" data-testid="more-shops">{moreBusy ? t.loadingMore : t.moreShops}</button>
    </div>
  );

  // Without a position the list holds only the first GLOBAL_SIZE shops of the city: the rest come with the customer's place.
  const canLocateMore = Boolean(!loc && !searchKey && base && full.current);
  const locateMoreButton = canLocateMore && (
    <div className="flex justify-center py-3">
      <button type="button" onClick={locate} disabled={status === "locating"} className="rounded-full bg-emerald-700 px-6 py-3 text-sm font-extrabold text-white shadow-sm active:scale-95 disabled:opacity-60" data-testid="locate-more">{status === "locating" ? t.finding : t.showNear}</button>
    </div>
  );
  // What the list cannot show by itself, said where the list is.
  const searchFailed = Boolean(searchKey) && searchFail === searchKey;
  // How many shops the list was cut at, when nothing on screen can bring the rest (0: it has them all).
  const areaCut = areaNow?.full && areaNow.n >= LAST_SIZE && !searchKey && (!fartherHidden || sure < SURE_KM);
  const capped = searchKey ? (found?.key === searchKey && found.shops.length >= SEARCH_SIZE ? SEARCH_SIZE : 0) : areaCut ? LAST_SIZE : 0;
  const notices = (
    <>
      {filtering && searching && <p role="status" className="text-sm font-semibold text-stone-600" data-testid="searching">{t.searching}</p>}
      {/* (when the whole list failed too, the bar above says it once, and its button asks for all of it again) */}
      {!failed && (searchFailed || (areaFail && areaFail === ck && !areaNow)) && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800" data-testid="fetch-failed">
          <span>{searchFailed ? t.searchFail : t.loadFail}</span>
          <button type="button" onClick={() => (searchFailed ? setSearchTry((n) => n + 1) : loadArea(ck, AREA_SIZES[0]))} className="shrink-0 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white">{t.tryAgain}</button>
        </div>
      )}
      {fixed && <p role="status" className="text-sm font-semibold text-stone-700" data-testid="search-fixed">{fillNb(t.searchFixed, { q: fixed })}</p>}
      {capped > 0 && <p className="text-xs font-semibold text-stone-600" data-testid="search-capped">{fillNb(t.searchCap, { n: capped })}</p>}
      {onlyOpen && result && !(searching && !result.length) && <OpenNote hidden={closedHidden} unknown={result.some((s) => !tellsHours(s))} onShow={result.length ? () => setOpenNow(false) : null} />}
    </>
  );

  // The shop list, with a heading where the group changes (only in the "Recommended" order, when nothing is searched).
  const grouped = sort === "rec" && !filtering;
  // Shops that paid to be shown first (a "Featured shop" boost) come before everything else, with a "Sponsored" tag, unless the customer is searching or filtering.
  // Each one comes with its own shop card, so it is shown whether or not the shop is in the list the customer has (a shop 4 km away is not in
  // the 5-minute-walk list; a whole-city one may be anywhere). When more qualify than fit, they take turns: the first draw uses the page's own time
  // (the same as the server's), then this phone's, fixed for the visit, because one saved page is shown to everyone for up to half an hour.
  const picks = useMemo(() => (!filtering ? featuredFor(featured, { today: istToday(new Date(turnAt)), loc, now: turnAt }) : []), [featured, loc, filtering, turnAt]);
  const featuredIds = useMemo(() => new Map(picks.map((f) => [f.slug, f.id])), [picks]);
  const sponsored = useMemo(
    () => picks.map((f) => (f.shop ? { ...f.shop, distanceKm: loc ? Math.round(distanceKm(loc, f.shop) * 100) / 100 : null } : result?.find((s) => s.slug === f.slug))).filter(Boolean),
    [picks, loc, result]
  );
  // The list below is EVERY shop, the sponsored ones too: the row above is an advertisement on top of the list, never a
  // replacement for a place in it. (Leaving them out once left "All shops" empty when every shop nearby had bought a boost.)
  const restTotal = result ? result.length : 0;
  // While only the shops a short walk away are shown, say so under the list and offer the rest (in both views).
  const fartherButton = fartherHidden && (
    <div className="flex justify-center py-3">
      <button type="button" onClick={showFarther} className="rounded-full bg-emerald-700 px-6 py-3 text-sm font-extrabold text-white shadow-sm active:scale-95" data-testid="farther-shops">{t.fartherShops}</button>
    </div>
  );
  // The products list carries at most PER_SHOP products of one shop: the shops that have more are named under it, each opening its full page.
  const bigShops = feed && !filtering && result ? result.filter((s) => (s.total ?? s.deals.length) > PER_SHOP) : [];
  const moreInShops = bigShops.length > 0 && (
    <section aria-label={t.moreInShops} className="space-y-2.5 pt-3" data-testid="more-in-shops">
      <h3 className="text-sm font-extrabold text-stone-700">{t.moreInShops}</h3>
      <div className="flex flex-wrap gap-2">
        {bigShops.map((s) => (
          <Link key={s.slug} prefetch={false} href={`/nearby/shop/${s.slug}`} data-nav="forward" className="flex min-h-10 max-w-full items-center gap-1.5 rounded-full bg-white px-4 text-sm font-bold text-stone-800 ring-1 ring-stone-300 active:scale-95">
            <span className="truncate">{s.name}</span>
            <span className="shrink-0 text-emerald-800">· {pl(t, "products", s.total ?? s.deals.length)} ›</span>
          </Link>
        ))}
      </div>
    </section>
  );
  const rows = [];
  if (result) {
    let last = -1;
    result.slice(0, shown).forEach((s, i) => {
      const tr = shopTier(s);
      if (grouped && tr !== last) {
        rows.push(
          <h3 key={`h${tr}`} className="flex items-center gap-2 pt-1 text-xs font-extrabold tracking-widest text-stone-500 uppercase lg:col-span-2">
            <span>{["🛒", "🏠", "🍰", "✨"][tr]} {t[`tier${tr}`]}</span>
            <span className="h-px flex-1 bg-stone-200" />
          </h3>
        );
        last = tr;
      }
      rows.push(<ShopCard key={s.slug} s={s} i={i} />);
    });
  }

  // The new look: the same lists, words and actions, drawn by another component.
  if (look)
    return (
      <LkHome
        {...{ was, tab, q, category, under, walk, within, sort, sortChips, loc, accuracy, status, feed, shown, failed, source, result, strips, cats, allDeals, savedDeals, saved, sponsored, featuredIds, recent, withKm, proof, todayPick, ads, generatedAt, viewKey }}
        {...{ filtering, searching, limited, searchFailed, capped, fixed, fartherHidden, moreShops, moreBusy, grouped, bigShops, productCount, restTotal, shopCount: withDistance ? withDistance.length : 0, areaFailed: Boolean(areaFail && areaFail === ck && !areaNow), canLocateMore, walkable: Boolean(loc && !filtering && walkShops.length >= MIN_NEAR) }}
        {...{ words, voice, sug, searchRef, listRef, moreRef, setQ, setTab, setCategory, setUnder, setSortKey, locate, forget, toggleWalk, toggleWithin, showFarther, clearAll, openChip, openNow, setOpenNow, onlyOpen, closedHidden, go, toList, pick, reloadAll }}
        showMore={() => setShown((n) => n + PAGE)}
        retry={() => (searchFailed ? setSearchTry((n) => n + 1) : loadArea(ck, AREA_SIZES[0]))}
        loadMoreShops={() => loadArea(ck, LAST_SIZE)}
      />
    );

  // (coming back, every card is its real height at once: an estimate for the ones not yet drawn would move the customer's place)
  return (
    <div className={`space-y-6 pb-28 ${was ? "nb-restored" : ""}`}>
      {/* Banner: a deep green hero with a gold price tag, the way to find shops near you, and search */}
      <section className="relative -mx-4 -mt-4 overflow-hidden rounded-b-[2rem] bg-gradient-to-br from-emerald-950 via-emerald-900 to-emerald-700 px-4 pt-4 pb-6 text-white shadow-lg lg:mx-0 lg:mt-3 lg:rounded-[2rem] lg:px-12 lg:py-12">
        <span className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-amber-400/25 blur-3xl" aria-hidden="true" />
        <span className="pointer-events-none absolute -bottom-24 -left-10 size-64 rounded-full bg-emerald-400/20 blur-3xl" aria-hidden="true" />
        <span className="pointer-events-none absolute inset-0 opacity-70" aria-hidden="true" style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.09) 1px, transparent 1px)", backgroundSize: "18px 18px" }} />
        <div className="relative grid items-center gap-5 lg:grid-cols-[1.2fr_1fr] lg:gap-10">
          <div className="space-y-3.5 lg:space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-extrabold tracking-[0.14em] text-amber-300 uppercase ring-1 ring-white/15">
                  <span className="size-1.5 rounded-full bg-amber-300" aria-hidden="true" /> {t.fresh}
                </p>
                <h1 className="mt-3 text-[1.75rem] leading-[1.1] font-black tracking-tight lg:text-6xl lg:leading-[1.05]">
                  {t.h1a}{" "}
                  <span className="bg-gradient-to-r from-amber-200 to-amber-400 bg-clip-text text-transparent">{t.h1b}</span>
                </h1>
                <p className="mt-2 text-sm text-emerald-50/90 lg:mt-4 lg:text-lg">{t.heroSub}</p>
              </div>
              <div className="shrink-0 pr-3 pl-2 lg:hidden"><NearbyHero3D percent={strips?.bestPercent || null} /></div>
            </div>
        {loc ? (
          <p className="relative flex items-center justify-between gap-2 rounded-2xl bg-white/15 px-4 py-2.5 text-sm font-bold text-white ring-1 ring-white/25">
            <span>📍 {sort === "near" ? t.nearestFirst : sort === "rec" ? t.essThenNear : t.showingDist}{accuracy && !accuracy.rough && <span className="block text-xs font-medium text-emerald-50" data-testid="loc-acc">{accuracy.text}</span>}</span>
            <span className="flex shrink-0 gap-2.5">
              <button type="button" onClick={locate} disabled={status === "locating"} className="nb-hit rounded-lg bg-white/20 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/30 disabled:opacity-60" data-testid="loc-update">{status === "locating" ? t.finding : t.locUpdate}</button>
              <button type="button" onClick={forget} className="nb-hit rounded-lg bg-white/20 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/30">{t.stop}</button>
            </span>
          </p>
        ) : (
          <button type="button" onClick={locate} disabled={status === "locating"} className="relative flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-400 py-3.5 text-base font-black text-emerald-950 shadow-lg shadow-black/25 ring-1 ring-amber-200 transition hover:brightness-105 active:scale-[0.98] disabled:opacity-70">
            {status === "locating" ? t.finding : t.showNear}
          </button>
        )}
        {accuracy?.rough && <p role="status" className="relative rounded-xl bg-white/90 px-3 py-2 text-sm text-stone-900" data-testid="loc-rough">{accuracy.text}</p>}
        {status === "denied" && <p role="alert" className="relative rounded-xl bg-white/90 px-3 py-2 text-sm text-stone-900">{t.locDenied}</p>}
        {status === "error" && <p role="alert" className="relative rounded-xl bg-white/90 px-3 py-2 text-sm text-stone-900">{t.locError}</p>}
        <div className="relative">
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 fill-none stroke-stone-500" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input
            ref={searchRef}
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setTab("home");
              sug.typed();
            }}
            {...sug.input}
            maxLength={60}
            enterKeyHint="search"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            onKeyDown={(e) => {
              if (sug.key(e)) return;
              if (e.key === "Enter") {
                e.currentTarget.blur(); // close the phone's keyboard and show what was found
                toList();
              }
            }}
            placeholder={t.searchPh}
            aria-label={t.searchAria}
            className={`w-full rounded-2xl border-0 bg-white py-3.5 ${voice.ready ? "pr-14" : "pr-4"} pl-11 text-base text-ink shadow-lg shadow-black/20 outline-none placeholder:text-stone-500 focus:ring-2 focus:ring-amber-300 lg:py-4 lg:text-lg`}
          />
          {voice.ready && (
            <button type="button" onClick={voice.toggle} aria-label={t.vcBtn} aria-pressed={Boolean(voice.state)} className={`absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center rounded-xl ${voice.state ? "bg-red-600 text-white motion-safe:animate-pulse" : "text-emerald-800 hover:bg-stone-100"}`} data-testid="voice">
              <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>
            </button>
          )}
        </div>
        <SuggestList s={sug} label={t.sugAria} className="relative" />
        {voice.state && (
          <div className="relative flex items-center gap-3 rounded-xl bg-white/90 py-1 pr-1 pl-3 text-sm text-stone-900" data-testid="voice-on">
            <p role="status" className="min-w-0 flex-1 font-semibold break-words">{voice.heard || voiceSays(voice, t.vcAsk, t.vcWait, t.vcHear, t.vcHearAs)}</p>
            <button type="button" onClick={voice.cancel} className="min-h-11 shrink-0 rounded-lg px-3 font-bold text-stone-700">{t.vcStop}</button>
          </div>
        )}
        {voice.problem && <p role="alert" className="relative rounded-xl bg-white/90 px-3 py-2 text-sm text-stone-900" data-testid="voice-problem">{t[voice.problem]}</p>}
        <ul className="relative flex flex-wrap gap-2 text-xs font-bold text-emerald-50" aria-label={t.whyAria}>
              {[t.trust1, t.trust2, t.trust3].map((w) => (
                <li key={w} className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 ring-1 ring-white/15"><span className="text-amber-300" aria-hidden="true">✓</span>{w}</li>
              ))}
            </ul>
          </div>
          <div className="relative hidden h-80 place-items-center lg:grid" aria-hidden="true">
            <div className="-mt-8 scale-[2.1]"><NearbyHero3D percent={strips?.bestPercent || null} /></div>
            {source && allDeals.length > 0 && (
              <div className="absolute inset-x-0 bottom-0 flex justify-center gap-3">
                <span className="rounded-2xl bg-white/15 px-4 py-2 text-sm font-extrabold ring-1 ring-white/25">🏷️ <CountText text={pl(t, "offersLive", (withDistance || []).reduce((n, s) => n + (s.total ?? s.deals.length), 0))} fromZero={late.current} /></span>
                <span className="rounded-2xl bg-white/15 px-4 py-2 text-sm font-extrabold ring-1 ring-white/25">🏪 <CountText text={pl(t, "shopsNear", withDistance.length)} fromZero={late.current} /></span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* The top of the home page, in this order: the banner, then the shops that paid to be shown first, then everything else. */}
      {tab === "home" && !filtering && <NearbyAds ads={ads} generatedAt={generatedAt} loc={loc} />}

      {tab === "home" && !filtering && sponsored.length > 0 && (
        <section aria-label={t.sponsored} className="space-y-2" data-testid="sponsored-section">
          <h3 className="flex items-center gap-2 text-xs font-extrabold tracking-widest text-amber-800 uppercase" data-testid="sponsored-head">
            <span>⭐ {t.sponsored}</span>
            <span className="h-px flex-1 bg-amber-200" />
          </h3>
          {/* A sideways row, so five of them don't push everything else far down the page; the next one peeks in to show there is more.
              Keyed by who is in it: when the list changes (the customer shares a position) the row starts again at its first card; otherwise the browser's snapping keeps the card it
              was on, which may now be the last one. */}
          <div key={sponsored.map((x) => x.slug).join(",")} className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] lg:mx-0 lg:scroll-px-0 lg:px-0 [&::-webkit-scrollbar]:hidden" data-testid="sponsored-row">
            {sponsored.map((s, i) => (
              <div key={`sp-${s.slug}`} className={`flex shrink-0 snap-start [&>article]:min-w-0 [&>article]:flex-1 ${sponsored.length === 1 ? "w-full" : "w-[88%] sm:w-[26rem] lg:w-[calc(50%-0.5rem)]"}`}>
                <ShopCard s={s} i={i} sponsor={featuredIds.get(s.slug)} />
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === "home" && !filtering && <HeadingBack entries={recent} shops={withKm} proof={proof} />}

      {tab === "home" && !filtering && todayPick && <TodaysPick pick={todayPick} />}

      {tab === "home" && !filtering && <NearbyAlerts loc={loc} looking={status === "locating"} />}

      {failed && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">
          <span>{t.loadFail}</span>
          <button type="button" onClick={reloadAll} className="shrink-0 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white">{t.tryAgain}</button>
        </div>
      )}

      {tab === "saved" ? (
        <section className="space-y-3" aria-label={t.savedAria}>
          <h2 className="nb-t-title">{t.savedTitle}</h2>
          {source === null ? (
            failed ? null : <SavedSkeleton />
          ) : savedDeals.length === 0 ? (
            <div className="rounded-3xl bg-white px-5 py-10 text-center ring-1 ring-stone-200">
              <p className="text-5xl" aria-hidden="true">🤍</p>
              <p className="mt-3 font-bold">{t.nothingSaved}</p>
              <p className="mt-1 text-sm text-stone-600">{t.savedHint}</p>
              <button type="button" onClick={() => go("home")} className="mt-4 rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white">{t.browse}</button>
            </div>
          ) : (
            <>
              {savedDeals.map((d) => <SavedRow key={d.id} d={d} />)}
              <p className="text-center text-xs text-stone-500">{t.savedLocal}</p>
            </>
          )}
        </section>
      ) : source === null ? (
        failed ? null : (
          <HomeSkeleton />
        )
      ) : (
        <>
          {/* Offer highlights (only when nothing is being searched) */}
          {!filtering && strips && allDeals.length > 0 && (
            <div className={`-mx-4 -mt-1 flex snap-x gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:auto-cols-fr lg:grid-flow-col lg:gap-4 lg:overflow-visible lg:px-0 ${noScrollbar}`}>
              {strips.bestPercent > 0 && <Highlight fromZero={late.current} i={0} emoji="🔥" title={fillNb(t.upTo, { n: strips.bestPercent })} sub={t.biggestDisc} tone="bg-gradient-to-br from-rose-600 to-orange-500" onClick={pick("top")} />}
              {strips.endingToday > 0 && <Highlight fromZero={late.current} i={1} emoji="⏰" title={fillNb(t.endingTodayN, { n: strips.endingToday })} sub={t.grabNow} tone="bg-gradient-to-br from-amber-500 to-red-500" onClick={pick("ending")} />}
              {strips.newToday > 0 && <Highlight fromZero={late.current} i={2} emoji="🆕" title={fillNb(t.newN, { n: strips.newToday })} sub={t.justAdded} tone="bg-gradient-to-br from-emerald-600 to-teal-500" onClick={pick("newest")} />}
              <Highlight fromZero={late.current} i={3} emoji="🏪" title={pl(t, "shops", withDistance.length)} sub={loc ? t.nearYou : t.offersToday} tone="bg-gradient-to-br from-violet-600 to-indigo-500" onClick={toList} />
            </div>
          )}

          {/* Shop by category: soft coloured tiles, daily essentials first */}
          {cats.length > 0 && (
            <section aria-label={t.shopByCat} className="space-y-2.5">
              <h2 className="nb-t-title">{t.shopByCat}</h2>
              <div className={`-mx-4 grid snap-x auto-cols-[4.9rem] grid-flow-col gap-x-2.5 gap-y-3 overflow-x-auto px-4 pb-1 ${cats.length > 5 ? "grid-rows-2" : "grid-rows-1"} py-1 lg:mx-0 lg:flex lg:flex-wrap lg:gap-x-5 lg:gap-y-4 lg:overflow-visible lg:px-0 ${noScrollbar}`} role="group">
                {[{ id: "", emoji: "🛍️", label: t.all }, ...cats.map((c) => ({ id: c.id, emoji: categoryById(c.id)?.emoji || "🏷️", label: catName(categoryById(c.id), lang) || c.id }))].map((c, i) => (
                  <button key={c.id || "all"} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)} style={{ "--i": i }} className="nb-rise group flex snap-start flex-col items-center gap-1 active:scale-95 lg:w-24">
                    <span className={`grid size-[4.4rem] place-items-center rounded-2xl bg-gradient-to-b text-[2rem] shadow-sm ring-2 transition group-hover:-translate-y-0.5 group-hover:shadow-md lg:size-24 lg:text-5xl ${c.id ? CAT_TINT[c.id] || "from-stone-100 to-white" : "from-stone-100 to-white"} ${category === c.id ? "scale-105 ring-emerald-600" : "ring-transparent"}`} aria-hidden="true">
                      <span className="drop-shadow-md">{c.emoji}</span>
                    </span>
                    <span className={`text-center text-xs leading-tight font-bold ${category === c.id ? "text-emerald-800" : "text-stone-700"}`}>{c.label}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Home strips */}
          {!filtering && strips && (
            <>
              {strips.essentials.length > 0 && (
                <Strip first title={t.stripEss} sub={t.stripEssSub} onMore={() => { setCategory(""); pick("rec")(); }}>
                  {strips.essentials.map((d, i) => <DealTile key={d.id} d={d} i={i} eager={i < 3} />)}
                </Strip>
              )}
              {!feed && strips.ending.length > 0 && (
                <Strip first={!strips.essentials.length} title={t.stripEnd} sub={t.stripEndSub} onMore={pick("ending")}>
                  {strips.ending.map((d, i) => <DealTile key={d.id} d={d} i={i} eager={!strips.essentials.length && i < 3} />)}
                </Strip>
              )}
              {!feed && strips.top.length > 0 && (
                <Strip title={t.stripTop} sub={t.stripTopSub} onMore={pick("top")}>
                  {strips.top.map((d, i) => <DealTile key={d.id} d={d} i={i} />)}
                </Strip>
              )}
              {!feed && strips.fresh.length > 0 && (
                <Strip title={t.stripNew} sub={t.stripNewSub} onMore={pick("newest")}>
                  {strips.fresh.map((d, i) => <DealTile key={d.id} d={d} i={i} />)}
                </Strip>
              )}
            </>
          )}

          {/* The shops */}
          <section ref={listRef} className="scroll-mt-4 space-y-3" aria-label={feed ? t.feedTitle : t.allShops}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 aria-live="polite" className="nb-t-title">{filtering ? pl(t, "productsInShops", productCount, { s: pl(t, "inShop", result.length) }) : feed ? t.feedTitle : fartherHidden ? t.walkChip : t.allShops}</h2>
              {filtering && (
                <button type="button" onClick={clearAll} className="nb-hit rounded-full bg-stone-200 px-3 py-1.5 text-xs font-bold text-stone-700">{t.clearFilters}</button>
              )}
            </div>
            <div className={`-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 ${noScrollbar}`} role="group" aria-label={t.sortFilterAria}>
              {openChip && <button type="button" aria-pressed={openNow} onClick={() => setOpenNow(!openNow)} className={chip(openNow)} data-testid="open-now">{t.openChip}</button>}
              {sortChips.map(([k, v]) => (
                <button key={k} type="button" aria-pressed={sort === k} onClick={() => setSortKey(k)} className={chip(sort === k)}>{t[`sort_${k}`]}</button>
              ))}
              {loc && !filtering && walkShops.length >= MIN_NEAR && <button type="button" aria-pressed={walk} onClick={toggleWalk} className={chip(walk)} data-testid="walk-chip">{t.walkChip}</button>}
              {loc && <button type="button" aria-pressed={within} onClick={toggleWithin} className={chip(within)}>{t.withinChip}</button>}
              <button type="button" aria-pressed={under === 500} onClick={() => setUnder(under === 500 ? null : 500)} className={chip(under === 500)}>{t.under500}</button>
              <button type="button" aria-pressed={under === 1000} onClick={() => setUnder(under === 1000 ? null : 1000)} className={chip(under === 1000)}>{t.under1000}</button>
            </div>
            {notices}
            {result.length === 0 && searching ? null : result.length === 0 ? (
              <div className="rounded-3xl bg-white px-5 py-10 text-center ring-1 ring-stone-200">
                <p className="text-5xl" aria-hidden="true">🔎</p>
                <p className="mt-3 text-stone-700">{onlyOpen && closedHidden > 0 ? (capped ? fillNb(t.openNoneCap, { n: capped }) : t.openNone) : filtering ? t.noMatch : limited ? t.noneWithin : t.noneListed}</p>
                {onlyOpen && closedHidden > 0 && <button type="button" onClick={() => setOpenNow(false)} className="mt-4 rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white" data-testid="open-off">{t.openOff}</button>}
                {filtering && <button type="button" onClick={clearAll} className="mt-4 rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white">{t.showEverything}</button>}
                {limited && <button type="button" onClick={toggleWithin} className="mt-4 rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white">{t.withinOff}</button>}
                {onlyOpen && moreShopsButton}
                {onlyOpen && locateMoreButton}
              </div>
            ) : feed ? (
              <FeedList shops={result} sort={sort} viewKey={viewKey} filtering={filtering} match={words} builtAt={generatedAt} openOnly={onlyOpen}>
                {moreInShops}
                {fartherButton}
                {moreShopsButton}
                {locateMoreButton}
              </FeedList>
            ) : (
              <>
                <div className="grid gap-3.5 lg:grid-cols-2 lg:gap-5">{rows}</div>
                {shown < restTotal && (
                  <div ref={moreRef} className="flex justify-center py-3">
                    <button type="button" onClick={() => setShown((n) => n + PAGE)} className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-stone-700 ring-1 ring-stone-300">{fillNb(t.showMore, { n: restTotal - shown })}</button>
                  </div>
                )}
                {shown >= restTotal && fartherButton}
                {shown >= restTotal && moreShopsButton}
                {shown >= restTotal && locateMoreButton}
              </>
            )}
          </section>
        </>
      )}

      {/* Bottom bar, like a shopping app */}
      <nav data-bottom-nav aria-label={t.menuAria} className="fixed inset-x-0 bottom-0 z-20 border-t border-stone-200 bg-white shadow-[0_-6px_20px_rgba(0,0,0,0.06)] lg:inset-x-auto lg:bottom-5 lg:left-1/2 lg:w-[30rem] lg:-translate-x-1/2 lg:overflow-hidden lg:rounded-2xl lg:border lg:shadow-2xl" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="mx-auto grid max-w-xl grid-cols-4 text-xs font-bold text-stone-500">
          {[
            { k: "home", label: t.navHome, on: tab === "home", act: () => go("home") },
            { k: "search", label: t.navSearch, on: false, act: () => { setTab("home"); window.scrollTo({ top: 0, behavior: scrollBehavior() }); setTimeout(() => searchRef.current?.focus(), 250); } },
            { k: "saved", label: t.navSaved, on: tab === "saved", act: () => go("saved"), badge: source ? savedDeals.length : saved.ids.length },
            { k: "share", label: t.navShare, on: false, act: () => shareOut({ title: "Nearby Deals", text: t.shareAppText, url: `${location.origin}/nearby`, copied: t.toastCopied }) },
          ].map((b) => (
            <button key={b.k} type="button" onClick={b.act} aria-current={b.on ? "page" : undefined} className={`relative flex flex-col items-center gap-0.5 py-2.5 active:bg-stone-100 ${b.on ? "text-emerald-700" : ""}`}>
              <NavIcon name={b.k} />
              {b.label}
              {b.on && <span className="absolute top-0 h-[3px] w-9 rounded-full bg-emerald-600" />}
              {b.badge > 0 && <span key={b.badge} className="nb-bump absolute top-1 right-[28%] grid min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-xs font-extrabold text-white">{b.badge}</span>}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
