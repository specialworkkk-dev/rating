"use client";

import { useEffect, useRef } from "react";
import { countAd } from "@/components/nearbyAdCount";
import { cardTap } from "@/components/cardTap";
import { freshEntry } from "@/lib/recentCore";
import { sheetShop } from "@/lib/nearbyUi";
import Link from "next/link";
import { fillNb, fmtDistT } from "@/lib/nearbyLang";
import { useNb } from "@/components/NbLang";
import NearbyHours from "@/components/NearbyHours";
import { HereLine, SoldTag } from "@/components/NearbyToday";
import DirectionsButton from "@/components/DirectionsButton";
import { OffBadge, Photo, inr } from "@/components/NearbyDeal";
import { openProduct } from "@/components/nearbyTap";
import { forgetHeading } from "@/components/nearbyRecent";
import { markPaid } from "@/components/nearbyTaste";
import { shopTier } from "@/lib/nearbyRank";
import { LkHeading, LkPick, LkShopCard } from "@/components/look/LkParts";

/** A shop that paid to be shown first (`sponsor` = its booking's id): its card is counted as seen once it has been half on screen for a second. */
function useSeen(sponsor) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!sponsor || !el || typeof IntersectionObserver === "undefined") return;
    let timer = null;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && e.intersectionRatio >= 0.5) {
          timer ??= setTimeout(() => {
            if (document.visibilityState === "visible") {
              countAd(sponsor, "view");
              io.disconnect();
            }
            timer = null;
          }, 1000);
        } else if (timer) {
          clearTimeout(timer);
          timer = null;
        }
      },
      { threshold: [0.5] }
    );
    io.observe(el);
    return () => {
      if (timer) clearTimeout(timer);
      io.disconnect();
    };
  }, [sponsor]);
  return ref;
}

/** A shop in the list: who and where, a sideways row of its products (whole photos), and the Directions button. */
export function ShopCard({ s, i = 0, sponsor = null }) {
  const { t, look } = useNb();
  const ref = useSeen(sponsor);
  const info = sponsor ? { ...sheetShop(s), ad: true } : sheetShop(s); // a paid card teaches the feed nothing
  const essential = shopTier(s) === 0;
  const one = s.deals.length === 1; // one product: a wide, large photo
  const many = s.deals.length >= 3; // three or more: a sideways row of big tiles
  // A paid card: any tap inside it is counted as a tap, and (whatever the look) teaches the feed nothing.
  const onTap = sponsor ? () => { countAd(sponsor, "click"); markPaid(s.slug); } : undefined;
  if (look) return <LkShopCard s={s} info={info} boxRef={ref} sponsor={sponsor} onTap={onTap} />;
  return (
    <article ref={ref} onClick={cardTap} onClickCapture={onTap} data-sponsored={sponsor ? "1" : undefined} style={{ "--i": i }} className={`${i < 4 ? "nb-rise " : ""}${sponsor ? "nb-sponsored " : ""}flex cursor-pointer flex-col overflow-hidden [contain-intrinsic-size:auto_470px] [content-visibility:auto] nb-card nb-card-panel`}>
      <Link data-card-main prefetch={false} href={`/nearby/shop/${s.slug}`} data-nav="forward" className="flex items-center gap-3 p-3.5 active:bg-stone-50">
        {s.logoUrl || s.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.logoUrl || s.photoUrl} alt="" loading="lazy" decoding="async" className="size-12 shrink-0 rounded-xl bg-white object-cover ring-1 ring-stone-200" />
        ) : (
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-100 to-lime-100 text-xl font-extrabold text-emerald-800" aria-hidden="true">{Array.from(s.name)[0]?.toUpperCase() || "🏪"}</span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="nb-t-head truncate">{s.name}</h2>
          <p className="truncate text-sm text-stone-600">
            📍 {s.area}
            {s.distanceKm != null ? ` · ${fmtDistT(t, s.distanceKm)}` : ""}
          </p>
          <NearbyHours hours={s.hours} className="mt-0.5" />
          <HereLine at={s.hereAt} className="mt-0.5" />
          {s.going > 0 && <p className="mt-0.5 text-xs font-bold text-emerald-800" data-testid="going-today">{fillNb(t.goingToday, { n: s.going })}</p>}
          <p className="mt-1 flex flex-wrap gap-1.5">
            {sponsor && <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-extrabold tracking-wide text-amber-900 uppercase ring-1 ring-amber-300" data-testid="sponsored-tag">{t.sponsored}</span>}
            {s.popular && <span className="rounded-md bg-orange-50 px-1.5 py-0.5 text-xs font-extrabold tracking-wide text-orange-700 uppercase ring-1 ring-orange-200" data-testid="popular-today">{t.popularToday}</span>}
            {essential && <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-xs font-extrabold tracking-wide text-emerald-800 uppercase ring-1 ring-emerald-200">{t.dailyEss}</span>}
            {s.bestPercent != null && <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-xs font-extrabold tracking-wide text-blue-700 uppercase ring-1 ring-blue-200">{fillNb(t.upTo, { n: s.bestPercent })}</span>}
          </p>
        </div>
        <span className="shrink-0 text-2xl text-stone-300" aria-hidden="true">›</span>
      </Link>

      <div className="flex flex-1 snap-x gap-2.5 overflow-x-auto px-3.5 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {s.deals.map((d) => (
          <button key={d.id} type="button" onClick={() => openProduct({ ...d, shop: info }, info)} className={`group shrink-0 snap-start text-left active:scale-[0.98] ${many ? "w-[9.75rem] lg:w-44" : one ? "w-full" : "w-[calc(50%-0.3125rem)]"}`} aria-label={`${d.name}: ${t.seeFull}`}>
            <span className="nb-photo relative block overflow-hidden ring-1 ring-stone-200">
              <OffBadge percent={d.percent} />
              <Photo d={d} full={one} fill zoom pad="p-1" className={`nb-photo ${one ? "aspect-[16/10]" : "aspect-[4/5]"}`} />
              <SoldTag d={d} className="absolute bottom-1.5 left-1.5" />
            </span>
            <span className="mt-1.5 line-clamp-2 block text-sm leading-snug font-semibold">{d.name}</span>
            <span className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
              <b className="text-base font-extrabold tabular-nums">{inr(d.newPrice)}</b>
              {d.oldPrice != null && <s className="text-xs text-stone-500">{inr(d.oldPrice)}</s>}
            </span>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-2 px-3.5 pb-3.5">
        {Number.isFinite(s.lat) && Number.isFinite(s.lng) ? (
          <DirectionsButton shop={info} best={s.bestPercent} className="rounded-xl bg-emerald-700 min-h-11 py-3 text-center flex items-center justify-center text-sm font-extrabold text-white shadow-sm active:scale-[0.98]" testid="card-go">
            {t.directionsGet}
          </DirectionsButton>
        ) : (
          <span />
        )}
        <Link prefetch={false} href={`/nearby/shop/${s.slug}`} data-nav="forward" className="rounded-xl bg-stone-100 min-h-11 px-4 py-3 text-center flex items-center justify-center text-sm font-extrabold text-stone-800 active:scale-[0.98]">
          {(s.total ?? s.deals.length) === 1 ? t.offerOne : fillNb(t.offersN, { n: s.total ?? s.deals.length })}
        </Link>
      </div>
    </article>
  );
}

/** One clear choice for a customer who scrolls without deciding: the shop and product to go for, with a Go now button. */
export function TodaysPick({ pick }) {
  const { t, look } = useNb();
  const { shop: s, deal: d, reason } = pick;
  const has = Number.isFinite(s.lat) && Number.isFinite(s.lng);
  if (look) return <LkPick pick={pick} />;
  return (
    <section aria-label={t.pickTitle} onClick={cardTap} className="nb-card nb-rise cursor-pointer overflow-hidden p-3.5 ring-2 ring-emerald-200" data-testid="todays-pick">
      <p className="text-xs font-extrabold tracking-widest text-emerald-800 uppercase">⭐ {t.pickTitle}</p>
      <div className="mt-2 flex gap-3">
        <button data-card-main type="button" onClick={() => openProduct({ ...d, shop: s }, s)} className="relative w-28 shrink-0 active:scale-[0.98]" aria-label={`${d.name}: ${t.seeFull}`}>
          <OffBadge percent={d.percent} />
          <Photo d={d} fill className="nb-photo aspect-square" pad="p-1" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-base leading-snug font-bold">{d.name}</p>
          <p className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5">
            <b className="text-xl font-extrabold tabular-nums">{inr(d.newPrice)}</b>
            {d.oldPrice != null && <s className="text-xs text-stone-500">{inr(d.oldPrice)}</s>}
          </p>
          <p className="truncate text-sm text-stone-700">{s.name} · {fmtDistT(t, s.distanceKm)}</p>
          <NearbyHours hours={s.hours} />
          <HereLine at={s.hereAt} />
          <p className="mt-1 text-xs font-semibold text-emerald-800">{reason === "ending" ? t.pickEnding : t.pickNear}</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto] gap-2">
        {has ? (
          <DirectionsButton shop={sheetShop(s)} deal={d} className="flex min-h-11 items-center justify-center rounded-xl bg-emerald-700 py-3 text-sm font-extrabold text-white shadow-sm active:scale-[0.98]" testid="pick-go">
            🧭 {t.goNow}
          </DirectionsButton>
        ) : <span />}
        <Link prefetch={false} href={`/nearby/shop/${s.slug}`} data-nav="forward" className="flex min-h-11 items-center justify-center rounded-xl bg-white px-4 text-sm font-bold text-stone-800 ring-1 ring-stone-300 active:scale-[0.98]">{t.pickSee}</Link>
      </div>
    </section>
  );
}

/**
 * "You were heading to": the shop (and product) a customer set off to in the last day, at the top of the home screen, so at the shop they can
 * open the product again or see every offer of that shop in one tap. Uses the fresh list when it has the shop; says so when the offer is gone.
 */
export function HeadingBack({ entries, shops, proof }) {
  const { t, look } = useNb();
  if (!entries.length) return null;
  if (look) return <LkHeading entries={entries} shops={shops} proof={proof} />;
  return (
    <section aria-label={t.recentTitle} className="space-y-2" data-testid="heading-back">
      {entries.map((e) => {
        const { shop: s, deal: d, ended } = freshEntry(e, shops, proof);
        return (
          <div key={e.shop.slug} onClick={cardTap} className="nb-card nb-rise cursor-pointer p-3.5 ring-2 ring-sky-200" data-testid="heading-entry">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-extrabold tracking-widest text-sky-800 uppercase">🧭 {t.recentTitle}</p>
              <button type="button" onClick={() => forgetHeading(e.shop.slug)} aria-label={`${t.recentForget}: ${s.name}`} className="nb-hit -mt-1 -mr-1 grid size-8 place-items-center rounded-full text-stone-500 active:scale-90">✕</button>
            </div>
            <p className="mt-1 truncate text-base font-extrabold">{s.name}{s.area ? <span className="font-medium text-stone-600"> · {s.area}</span> : null}</p>
            {d && (
              <button data-card-main type="button" onClick={() => openProduct({ ...d, shop: s }, s)} className="mt-2 flex w-full items-center gap-3 rounded-xl bg-stone-50 p-2 text-left ring-1 ring-stone-200 active:scale-[0.99]" aria-label={`${d.name}: ${t.seeFull}`} data-testid="heading-product">
                <Photo d={d} className="nb-photo size-16 shrink-0 rounded-lg" pad="p-0.5" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm font-semibold">{d.name}</span>
                  <SoldTag d={d} className="inline-block" />
                  <span className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
                    {d.newPrice != null && <b className="text-base font-extrabold">{inr(d.newPrice)}</b>}
                    {d.oldPrice != null && <s className="text-xs text-stone-500">{inr(d.oldPrice)}</s>}
                  </span>
                </span>
              </button>
            )}
            {ended && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900" data-testid="heading-ended">{t.recentGone}</p>}
            <Link prefetch={false} href={`/nearby/shop/${s.slug}`} data-nav="forward" {...(d ? {} : { "data-card-main": true })} className="mt-2 flex min-h-11 items-center justify-center rounded-xl bg-sky-700 px-4 text-sm font-extrabold text-white shadow-sm active:scale-[0.98]" data-testid="heading-shop">{t.recentSee}</Link>
          </div>
        );
      })}
    </section>
  );
}
