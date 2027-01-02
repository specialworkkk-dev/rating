"use client";

import Link from "next/link";
import FeedList from "@/components/FeedList";
import SuggestList from "@/components/SuggestList";
import LkIcon from "@/components/look/LkIcon";
import { LkHomeSkeleton, LkSavedSkeleton } from "@/components/look/LkSkeleton";
import { plain } from "@/components/look/words";
import { useNb } from "@/components/NbLang";
import NearbyAds from "@/components/NearbyAds";
import NearbyAlerts from "@/components/NearbyAlerts";
import OpenNote from "@/components/OpenNote";
import { DealTile, SavedRow } from "@/components/NearbyDeal";
import { HeadingBack, ShopCard, TodaysPick } from "@/components/NearbyParts";
import { scrollBehavior } from "@/components/nearbyTap";
import { shareOut } from "@/components/useNearbySaved";
import { categoryById } from "@/lib/dealsCore";
import { catName, fillNb, pl } from "@/lib/nearbyLang";
import { shopTier } from "@/lib/nearbyRank";
import { voiceSays } from "@/lib/voiceCore";
import { tellsHours } from "@/lib/nearbyUi";

/** A sideways row of products with a heading and "See all". */
function Strip({ title, sub, onMore, deals, eager = false }) {
  const { t } = useNb();
  return (
    <section aria-label={plain(title)}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="lk-h2">{plain(title)}</h2>
          <p className="lk-small">{sub}</p>
        </div>
        <button type="button" onClick={onMore} className="lk-text shrink-0 text-[0.9375rem] text-[var(--lk-green)]">{t.seeAll}</button>
      </div>
      <div className="lk-scroll">{deals.map((d, i) => <DealTile key={d.id} d={d} i={i} eager={eager && i < 3} />)}</div>
    </section>
  );
}

const Problem = ({ text, onRetry, testid }) => {
  const { t } = useNb();
  return (
    <div role="alert" className="lk-note lk-note-bad flex items-center justify-between gap-3" data-testid={testid}>
      <span>{text}</span>
      <button type="button" onClick={onRetry} className="lk-btn shrink-0">{t.tryAgain}</button>
    </div>
  );
};

const Empty = ({ icon, title, text, children }) => (
  <div className="lk-card flex flex-col items-center gap-3 px-5 py-9 text-center">
    <LkIcon name={icon} className="!h-9 !w-9 text-[var(--lk-soft)]" />
    <p className="text-lg font-bold">{title}</p>
    {text && <p className="lk-small max-w-xs">{text}</p>}
    {children}
  </div>
);

/**
 * The customer's home screen in the new look. It decides nothing: every list, number and action comes from NearbyApp, so what a
 * customer can find and do is the same in both looks. In order: search and place, kinds of product, paid places, then everything.
 */
export default function LkHome(v) {
  const { t, lang } = useNb();
  const { tab, filtering, loc, status, strips, result, feed } = v;
  const home = tab === "home";
  const locating = status === "locating";
  const flip = (n) => () => v.setUnder(v.under === n ? null : n);
  const quick = strips
    ? [
        strips.bestPercent > 0 && [fillNb(t.upTo, { n: strips.bestPercent }), v.pick("top")],
        strips.endingToday > 0 && [fillNb(t.endingTodayN, { n: strips.endingToday }), v.pick("ending")],
        strips.newToday > 0 && [fillNb(t.newN, { n: strips.newToday }), v.pick("newest")],
        [pl(t, "shops", v.shopCount), v.toList],
      ].filter(Boolean)
    : [];
  const under = (
    <>
      {v.bigShops.length > 0 && (
        <section aria-label={t.moreInShops} className="pt-4" data-testid="more-in-shops">
          <h3 className="lk-h2 mb-2.5">{t.moreInShops}</h3>
          <div className="flex flex-wrap gap-2">
            {v.bigShops.map((s) => (
              <Link key={s.slug} prefetch={false} href={`/nearby/shop/${s.slug}`} data-nav="forward" className="lk-chip max-w-full">
                <span className="truncate">{s.name}</span>
                <span className="shrink-0 text-[var(--lk-green)]">{pl(t, "products", s.total ?? s.deals.length)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
      {v.fartherHidden && <button type="button" onClick={v.showFarther} className="lk-btn lk-go lk-wide mt-4" data-testid="farther-shops">{t.fartherShops}</button>}
      {v.moreShops && <button type="button" disabled={v.moreBusy} onClick={v.loadMoreShops} className="lk-btn lk-go lk-wide mt-4" data-testid="more-shops">{v.moreBusy ? t.loadingMore : t.moreShops}</button>}
      {v.canLocateMore && <button type="button" onClick={v.locate} disabled={locating} className="lk-btn lk-yellow lk-wide mt-4" data-testid="locate-more"><LkIcon name="pin" />{locating ? t.finding : plain(t.showNear)}</button>}
    </>
  );
  const rows = [];
  if (result) {
    let last = -1;
    result.slice(0, v.shown).forEach((s, i) => {
      const tr = shopTier(s);
      if (v.grouped && tr !== last) rows.push(<h3 key={`h${tr}`} className="lk-tier lg:col-span-2">{t[`tier${tr}`]}</h3>);
      last = tr;
      rows.push(<ShopCard key={s.slug} s={s} i={i} />);
    });
  }
  const tabs = [
    { k: "home", label: t.navHome, on: home, act: () => v.go("home") },
    { k: "search", label: t.navSearch, act: () => { v.setTab("home"); window.scrollTo({ top: 0, behavior: scrollBehavior() }); setTimeout(() => v.searchRef.current?.focus(), 250); } },
    { k: "heart", label: t.navSaved, on: !home, act: () => v.go("saved"), badge: v.source ? v.savedDeals.length : v.saved.ids.length },
    { k: "share", label: t.navShare, act: () => shareOut({ title: "Nearby Deals", text: t.shareAppText, url: `${location.origin}/nearby`, copied: t.toastCopied }) },
  ];

  return (
    <div className={`lk-home ${v.was ? "nb-restored" : ""}`}>
      <div className="lk-band lk-hello">
        <h1>{t.h1a} {t.h1b}</h1>
        <p>{t.heroSub}</p>
      </div>
      <div className="lk-band lk-search">
        <div className="lk-sbox">
          <label>
            <LkIcon name="search" />
            <input
              ref={v.searchRef}
              type="search"
              value={v.q}
              onChange={(e) => {
                v.setQ(e.target.value);
                v.setTab("home");
                v.sug.typed();
              }}
              {...v.sug.input}
              maxLength={60}
              enterKeyHint="search"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              onKeyDown={(e) => {
                if (v.sug.key(e) || e.key !== "Enter") return;
                e.currentTarget.blur(); // close the phone's keyboard and show what was found
                v.toList();
              }}
              placeholder={t.searchPh}
              aria-label={t.searchAria}
            />
            {v.voice.ready && <span className="w-9 shrink-0" />}
          </label>
          {v.voice.ready && <button type="button" onClick={v.voice.toggle} aria-label={t.vcBtn} aria-pressed={Boolean(v.voice.state)} className="lk-mic" data-testid="voice"><LkIcon name="mic" /></button>}
        </div>
        <SuggestList s={v.sug} label={t.sugAria} className="absolute z-10 mt-1 w-[calc(100%-2rem)]" />
        {v.voice.state && (
          <div className="lk-note mt-2 flex items-center gap-3" data-testid="voice-on">
            <p role="status" className="min-w-0 flex-1 font-semibold break-words">{v.voice.heard || voiceSays(v.voice, t.vcAsk, t.vcWait, t.vcHear, t.vcHearAs)}</p>
            <button type="button" onClick={v.voice.cancel} className="lk-text shrink-0">{t.vcStop}</button>
          </div>
        )}
        {v.voice.problem && <p role="alert" className="lk-note mt-2" data-testid="voice-problem">{t[v.voice.problem]}</p>}
      </div>
      <div className="lk-band lk-place">
        {loc ? (
          <div className="lk-place-on">
            <LkIcon name="pin" className="mr-2 text-[var(--lk-tag)]" />
            <span className="min-w-0 flex-1">{v.sort === "near" ? t.nearestFirst : v.sort === "rec" ? t.essThenNear : t.showingDist}{v.accuracy && !v.accuracy.rough && <span className="block text-sm font-normal" data-testid="loc-acc">{v.accuracy.text}</span>}</span>
            <button type="button" onClick={v.locate} disabled={locating} className="lk-text" data-testid="loc-update">{locating ? t.finding : t.locUpdate}</button>
            <button type="button" onClick={v.forget} className="lk-text -mr-2.5">{t.stop}</button>
          </div>
        ) : (
          <button type="button" onClick={v.locate} disabled={locating} className="lk-btn lk-yellow lk-wide"><LkIcon name="pin" />{locating ? t.finding : plain(t.showNear)}</button>
        )}
        {v.accuracy?.rough && <p role="status" className="lk-note mt-2.5" data-testid="loc-rough">{v.accuracy.text}</p>}
        {(status === "denied" || status === "error") && <p role="alert" className="lk-note mt-2.5">{status === "denied" ? t.locDenied : t.locError}</p>}
      </div>

      {home && v.cats.length > 0 && (
        <section aria-label={t.shopByCat} className="lk-band lk-cats !text-inherit !bg-white">
          <h2 className="sr-only">{t.shopByCat}</h2>
          <div className="lk-scroll" role="group" aria-label={t.shopByCat}>
            {[{ id: "", emoji: "🛍️", label: t.all }, ...v.cats.map((c) => ({ id: c.id, emoji: categoryById(c.id)?.emoji || "🏷️", label: catName(categoryById(c.id), lang) || c.id }))].map((c) => (
              <button key={c.id || "all"} type="button" aria-pressed={v.category === c.id} onClick={() => v.setCategory(c.id)} className="lk-cat"><i aria-hidden="true">{c.emoji}</i>{c.label}</button>
            ))}
          </div>
        </section>
      )}

      <div className="lk-body">
        {/* What shops paid for comes first, as in the other look: the banner, then the sponsored shops. */}
        {home && !filtering && <NearbyAds ads={v.ads} generatedAt={v.generatedAt} loc={loc} />}
        {home && !filtering && v.sponsored.length > 0 && (
          <section aria-label={t.sponsored} data-testid="sponsored-section">
            <h2 className="lk-h2 mb-2" data-testid="sponsored-head">{t.sponsored}</h2>
            <div key={v.sponsored.map((x) => x.slug).join(",")} className="lk-scroll lk-paid-row py-0.5" data-testid="sponsored-row">
              {v.sponsored.map((s, i) => (
                <div key={`sp-${s.slug}`} className={`flex [&>article]:min-w-0 [&>article]:flex-1 ${v.sponsored.length === 1 ? "w-full" : "w-[88%] sm:w-[26rem]"}`}>
                  <ShopCard s={s} i={i} sponsor={v.featuredIds.get(s.slug)} />
                </div>
              ))}
            </div>
          </section>
        )}
        {home && !filtering && <HeadingBack entries={v.recent} shops={v.withKm} proof={v.proof} />}
        {home && !filtering && v.todayPick && <TodaysPick pick={v.todayPick} />}
        {home && !filtering && <NearbyAlerts loc={loc} looking={locating} />}
        {v.failed && <Problem text={t.loadFail} onRetry={v.reloadAll} />}

        {!home ? (
          <section aria-label={t.savedAria} className="space-y-3">
            <h2 className="lk-h2">{plain(t.savedTitle)}</h2>
            {v.source === null ? (
              v.failed ? null : <LkSavedSkeleton />
            ) : v.savedDeals.length === 0 ? (
              <Empty icon="heart" title={t.nothingSaved} text={t.lkSavedHint}><button type="button" onClick={() => v.go("home")} className="lk-btn lk-go">{t.browse}</button></Empty>
            ) : (
              <>
                {v.savedDeals.map((d) => <SavedRow key={d.id} d={d} />)}
                <p className="lk-small text-center">{t.savedLocal}</p>
              </>
            )}
          </section>
        ) : v.source === null ? (
          v.failed ? null : <LkHomeSkeleton />
        ) : (
          <>
            {!filtering && strips && v.allDeals.length > 0 && (
              <div className="lk-scroll">
                {quick.map(([label, act], i) => <button key={i} type="button" onClick={act} className="lk-chip"><b>{label}</b></button>)}
              </div>
            )}
            {!filtering && strips && strips.essentials.length > 0 && <Strip eager title={t.stripEss} sub={t.stripEssSub} deals={strips.essentials} onMore={() => { v.setCategory(""); v.pick("rec")(); }} />}
            {!filtering && !feed && strips?.ending.length > 0 && <Strip eager={!strips.essentials.length} title={t.stripEnd} sub={t.stripEndSub} deals={strips.ending} onMore={v.pick("ending")} />}
            {!filtering && !feed && strips?.top.length > 0 && <Strip title={t.stripTop} sub={t.stripTopSub} deals={strips.top} onMore={v.pick("top")} />}
            {!filtering && !feed && strips?.fresh.length > 0 && <Strip title={t.stripNew} sub={t.stripNewSub} deals={strips.fresh} onMore={v.pick("newest")} />}

            <section ref={v.listRef} className="scroll-mt-20 space-y-3" aria-label={feed ? t.feedTitle : t.allShops}>
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <h2 aria-live="polite" className="lk-h2">{filtering ? pl(t, "productsInShops", v.productCount, { s: pl(t, "inShop", result.length) }) : feed ? t.feedTitle : v.fartherHidden ? plain(t.walkChip) : t.allShops}</h2>
                {filtering && <button type="button" onClick={v.clearAll} className="lk-text -mr-2.5 text-[0.9375rem] text-[var(--lk-green)]">{t.clearFilters}</button>}
              </div>
              <div className="lk-scroll" role="group" aria-label={t.sortFilterAria}>
                <span className="lk-chip lk-sort">
                  <LkIcon name="sort" className="!h-5 !w-5" />
                  <span aria-hidden="true">{t[`sort_${v.sort}`]}</span>
                  <LkIcon name="down" className="!h-4 !w-4" />
                  <select value={v.sort} onChange={(e) => v.setSortKey(e.target.value)} aria-label={t.lkSort} data-testid="sort">
                    {v.sortChips.map(([k]) => <option key={k} value={k}>{t[`sort_${k}`]}</option>)}
                  </select>
                </span>
                {v.openChip && <button type="button" aria-pressed={v.openNow} onClick={() => v.setOpenNow(!v.openNow)} className="lk-chip" data-testid="open-now">{t.openChip}</button>}
                {v.walkable && <button type="button" aria-pressed={v.walk} onClick={v.toggleWalk} className="lk-chip" data-testid="walk-chip">{plain(t.walkChip)}</button>}
                {loc && <button type="button" aria-pressed={v.within} onClick={v.toggleWithin} className="lk-chip">{plain(t.withinChip)}</button>}
                <button type="button" aria-pressed={v.under === 500} onClick={flip(500)} className="lk-chip">{t.under500}</button>
                <button type="button" aria-pressed={v.under === 1000} onClick={flip(1000)} className="lk-chip">{t.under1000}</button>
              </div>
              {filtering && v.searching && <p role="status" className="font-semibold text-[var(--lk-soft)]" data-testid="searching">{t.searching}</p>}
              {!v.failed && (v.searchFailed || v.areaFailed) && <Problem text={v.searchFailed ? t.searchFail : t.loadFail} onRetry={v.retry} testid="fetch-failed" />}
              {v.fixed && <p role="status" className="font-semibold text-[var(--lk-soft)]" data-testid="search-fixed">{fillNb(t.searchFixed, { q: v.fixed })}</p>}
              {v.capped > 0 && <p className="lk-small" data-testid="search-capped">{fillNb(t.searchCap, { n: v.capped })}</p>}
              {v.onlyOpen && !(v.searching && !result.length) && <OpenNote hidden={v.closedHidden} unknown={result.some((s) => !tellsHours(s))} onShow={result.length ? () => v.setOpenNow(false) : null} />}
              {result.length === 0 && v.searching ? null : result.length === 0 ? (
                <Empty icon="search" title={v.onlyOpen && v.closedHidden > 0 ? (v.capped ? fillNb(t.openNoneCap, { n: v.capped }) : t.openNone) : filtering ? t.noMatch : v.limited ? t.noneWithin : t.noneListed}>
                  {v.onlyOpen && v.closedHidden > 0 && <button type="button" onClick={() => v.setOpenNow(false)} className="lk-btn lk-go" data-testid="open-off">{t.openOff}</button>}
                  {filtering && <button type="button" onClick={v.clearAll} className="lk-btn lk-go">{t.showEverything}</button>}
                  {v.limited && <button type="button" onClick={v.toggleWithin} className="lk-btn lk-go">{t.withinOff}</button>}
                  {v.onlyOpen && (v.moreShops || v.canLocateMore) && <div className="w-full">{under}</div>}
                </Empty>
              ) : feed ? (
                <FeedList shops={result} sort={v.sort} viewKey={v.viewKey} filtering={filtering} match={v.words} builtAt={v.generatedAt} openOnly={v.onlyOpen}>{under}</FeedList>
              ) : (
                <>
                  <div className="lk-shops grid grid-cols-[minmax(0,1fr)] gap-3">{rows}</div>
                  {v.shown < v.restTotal ? (
                    <div ref={v.moreRef}><button type="button" onClick={v.showMore} className="lk-btn lk-wide">{fillNb(t.showMore, { n: v.restTotal - v.shown })}</button></div>
                  ) : under}
                </>
              )}
            </section>
          </>
        )}
      </div>

      <nav aria-label={t.menuAria} className="lk-nav">
        <div>
          {tabs.map((b) => (
            <button key={b.k} type="button" onClick={b.act} aria-current={b.on ? "page" : undefined} className="lk-tab">
              <span className="lk-pip"><LkIcon name={b.k} /></span>
              {b.label}
              {b.badge > 0 && <span className="lk-count">{b.badge}</span>}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}
