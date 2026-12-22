"use client";

import Link from "next/link";
import { fmtKm } from "@/lib/dealsCore";

const inr = (n) => (n == null ? "" : `₹${Number(n).toLocaleString("en-IN")}`);
const endFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** One product: photo, prices, % off and the last day. size "row" = a single product shown big with the details beside the photo. */
export function Product({ d, size = "md" }) {
  const save = d.oldPrice != null && d.newPrice != null ? d.oldPrice - d.newPrice : null;
  const photo = (
    <div className={`relative overflow-hidden rounded-2xl bg-stone-100 ${size === "row" ? "size-36 shrink-0 sm:size-44" : size === "sm" ? "aspect-square" : "aspect-[4/3]"}`}>
      {d.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.imageUrl} alt={d.name} loading="lazy" className="size-full object-cover" />
      ) : (
        <div className="grid size-full place-items-center text-4xl" aria-hidden="true">🏷️</div>
      )}
      {d.percent != null && <span className="absolute top-2 left-2 rounded-full bg-red-600 px-2.5 py-1 text-xs font-extrabold text-white shadow">{d.percent}% OFF</span>}
    </div>
  );
  if (size === "row") {
    return (
      <div className="flex min-w-0 items-center gap-4">
        {photo}
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-lg leading-snug font-bold">{d.name}</p>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
            {d.newPrice != null && <b className="text-2xl">{inr(d.newPrice)}</b>}
            {d.oldPrice != null && <s className="text-base text-stone-500">{inr(d.oldPrice)}</s>}
          </p>
          {save != null && save > 0 && <p className="mt-1 inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-800">You save {inr(save)}</p>}
          <p className="mt-1.5 text-xs text-stone-500">⏳ Till {endFmt.format(new Date(d.endsAt))}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="min-w-0">
      {photo}
      <p className="mt-1.5 truncate text-sm font-semibold">{d.name}</p>
      <p className="text-sm">
        {d.newPrice != null && <b>{inr(d.newPrice)}</b>} {d.oldPrice != null && <s className="text-stone-500">{inr(d.oldPrice)}</s>}
      </p>
      <p className="text-xs text-stone-500">Till {endFmt.format(new Date(d.endsAt))}</p>
    </div>
  );
}

/** A shop in the list: name, area, distance and a strip of its products. */
export function ShopCard({ s }) {
  return (
    <Link href={`/nearby/shop/${s.slug}`} className="block rounded-3xl bg-white p-4 shadow-sm ring-1 ring-stone-200 active:scale-[0.99]">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold">{s.name}</h2>
          <p className="truncate text-sm text-stone-600">📍 {s.area}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {s.distanceKm != null && <p className="rounded-full bg-sky-50 px-2.5 py-0.5 text-sm font-bold text-sky-800">{fmtKm(s.distanceKm)}</p>}
          {s.bestPercent != null && <p className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-bold text-red-700">up to {s.bestPercent}% off</p>}
        </div>
      </div>
      {(() => {
        const shown = s.deals.slice(0, 3);
        if (shown.length === 1) return <div className="mt-3"><Product d={shown[0]} size="row" /></div>;
        return (
          <div className={`mt-3 grid gap-2 ${shown.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
            {shown.map((d) => (
              <Product key={d.id} d={d} size={shown.length === 2 ? "md" : "sm"} />
            ))}
          </div>
        );
      })()}
      <p className="mt-3 rounded-xl bg-sky-50 py-2 text-center text-sm font-bold text-sky-800">
        {s.deals.length > 3 ? `See all ${s.deals.length} offers` : "See the offers"}, directions & call ›
      </p>
    </Link>
  );
}
