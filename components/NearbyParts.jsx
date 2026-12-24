"use client";

import Link from "next/link";
import { fillNb, fmtKmT } from "@/lib/nearbyLang";
import { useNb } from "@/components/NbLang";
import NearbyHours from "@/components/NearbyHours";
import { OffBadge, Photo, inr } from "@/components/NearbyDeal";
import { mapsUrl, openProduct, tap } from "@/components/nearbyTap";
import { shopTier } from "@/lib/nearbyRank";

/** A shop in the list: who and where, a sideways row of its products (whole photos), and the Directions button. */
export function ShopCard({ s, i = 0 }) {
  const { t } = useNb();
  const info = { slug: s.slug, name: s.name, area: s.area, address: s.address, phone: s.phone, logoUrl: s.logoUrl, photoUrl: s.photoUrl, lat: s.lat, lng: s.lng, distanceKm: s.distanceKm ?? null };
  const essential = shopTier(s) === 0;
  const one = s.deals.length === 1; // one product: a wide, large photo
  const many = s.deals.length >= 3; // three or more: a sideways row of big tiles
  return (
    <article style={{ "--i": i }} className={`${i < 4 ? "nb-rise " : ""}flex flex-col overflow-hidden [contain-intrinsic-size:auto_470px] [content-visibility:auto] nb-card nb-card-panel`}>
      <Link href={`/nearby/shop/${s.slug}`} data-nav="forward" className="flex items-center gap-3 p-3.5 active:bg-stone-50">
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
            {s.distanceKm != null ? ` · ${fmtKmT(t, s.distanceKm)}` : ""}
          </p>
          <NearbyHours hours={s.hours} className="mt-0.5" />
          <p className="mt-1 flex flex-wrap gap-1.5">
            {essential && <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-emerald-800 uppercase ring-1 ring-emerald-200">{t.dailyEss}</span>}
            {s.bestPercent != null && <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-blue-700 uppercase ring-1 ring-blue-200">{fillNb(t.upTo, { n: s.bestPercent })}</span>}
          </p>
        </div>
        <span className="shrink-0 text-2xl text-stone-300" aria-hidden="true">›</span>
      </Link>

      <div className="flex flex-1 snap-x gap-2.5 overflow-x-auto px-3.5 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {s.deals.map((d) => (
          <button key={d.id} type="button" onClick={() => openProduct({ ...d, shop: info }, info)} className={`group shrink-0 snap-start text-left active:scale-[0.98] ${many ? "w-[9.75rem] lg:w-44" : one ? "w-full" : "w-[calc(50%-0.3125rem)]"}`} aria-label={`${d.name}: ${t.seeFull}`}>
            <span className="nb-photo relative block overflow-hidden ring-1 ring-stone-200">
              <OffBadge percent={d.percent} />
              <Photo d={d} fill zoom pad="p-1" className={`nb-photo ${one ? "aspect-[16/10]" : "aspect-[4/5]"}`} />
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
          <a href={mapsUrl(s.lat, s.lng)} target="_blank" rel="noopener noreferrer" onClick={() => tap(s.slug, "directions")} className="rounded-xl bg-emerald-700 min-h-11 py-3 text-center flex items-center justify-center text-sm font-extrabold text-white shadow-sm active:scale-[0.98]">
            {t.directionsGet}
          </a>
        ) : (
          <span />
        )}
        <Link href={`/nearby/shop/${s.slug}`} data-nav="forward" className="rounded-xl bg-stone-100 min-h-11 px-4 py-3 text-center flex items-center justify-center text-sm font-extrabold text-stone-800 active:scale-[0.98]">
          {s.deals.length === 1 ? t.offerOne : fillNb(t.offersN, { n: s.deals.length })}
        </Link>
      </div>
    </article>
  );
}
