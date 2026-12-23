"use client";

import Link from "next/link";
import { fillNb, fmtKmT } from "@/lib/nearbyLang";
import { useNb } from "@/components/NbLang";
import { OffBadge, Photo, inr } from "@/components/NearbyDeal";
import { mapsUrl, openProduct, tap } from "@/components/nearbyTap";
import { shopTier } from "@/lib/nearbyRank";

/** A shop in the list: who and where, a sideways row of its products (whole photos), and the Directions button. */
export function ShopCard({ s, i = 0 }) {
  const { t } = useNb();
  const info = { slug: s.slug, name: s.name, area: s.area, address: s.address, phone: s.phone, logoUrl: s.logoUrl, photoUrl: s.photoUrl, lat: s.lat, lng: s.lng, distanceKm: s.distanceKm ?? null };
  const essential = shopTier(s) === 0;
  return (
    <article style={{ "--i": i }} className={`${i < 4 ? "nb-rise " : ""}flex flex-col overflow-hidden [contain-intrinsic-size:auto_340px] [content-visibility:auto] rounded-3xl bg-white shadow-sm ring-1 ring-stone-200 transition hover:shadow-xl hover:ring-emerald-300`}>
      <Link href={`/nearby/shop/${s.slug}`} className="flex items-center gap-3 p-3.5 active:bg-stone-50">
        {s.logoUrl || s.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={s.logoUrl || s.photoUrl} alt="" loading="lazy" decoding="async" className="size-12 shrink-0 rounded-xl bg-white object-cover ring-1 ring-stone-200" />
        ) : (
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-100 to-lime-100 text-xl font-extrabold text-emerald-800" aria-hidden="true">{Array.from(s.name)[0]?.toUpperCase() || "🏪"}</span>
        )}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[17px] leading-tight font-extrabold">{s.name}</h2>
          <p className="truncate text-sm text-stone-600">
            📍 {s.area}
            {s.distanceKm != null ? ` · ${fmtKmT(t, s.distanceKm)}` : ""}
          </p>
          <p className="mt-1 flex flex-wrap gap-1.5">
            {essential && <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-emerald-800 uppercase ring-1 ring-emerald-200">{t.dailyEss}</span>}
            {s.bestPercent != null && <span className="rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-blue-700 uppercase ring-1 ring-blue-200">{fillNb(t.upTo, { n: s.bestPercent })}</span>}
          </p>
        </div>
        <span className="shrink-0 text-2xl text-stone-300" aria-hidden="true">›</span>
      </Link>

      <div className="flex flex-1 snap-x gap-2.5 overflow-x-auto px-3.5 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {s.deals.map((d) => (
          <button key={d.id} type="button" onClick={() => openProduct({ ...d, shop: info }, info)} className="w-[6.6rem] shrink-0 snap-start text-left active:scale-[0.97]" aria-label={`${d.name}: ${t.seeFull}`}>
            <span className="relative block rounded-xl ring-1 ring-stone-200">
              <OffBadge percent={d.percent} className="!left-1 !px-1.5 !text-[9px]" />
              <Photo d={d} className="aspect-square rounded-xl" pad="p-1.5" />
            </span>
            <span className="mt-1 line-clamp-1 block text-xs font-semibold">{d.name}</span>
            <span className="block text-sm">
              <b className="tabular-nums">{inr(d.newPrice)}</b> {d.oldPrice != null && <s className="text-[11px] text-stone-500">{inr(d.oldPrice)}</s>}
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
        <Link href={`/nearby/shop/${s.slug}`} className="rounded-xl bg-stone-100 min-h-11 px-4 py-3 text-center flex items-center justify-center text-sm font-extrabold text-stone-800 active:scale-[0.98]">
          {s.deals.length === 1 ? t.offerOne : fillNb(t.offersN, { n: s.deals.length })}
        </Link>
      </div>
    </article>
  );
}
