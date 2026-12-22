"use client";

import Link from "next/link";
import { categoryById, fmtKm } from "@/lib/dealsCore";
import { endsIn, isNew, savings, shareText } from "@/lib/nearbyUi";
import { shareOut, useSaved } from "@/components/useNearbySaved";

export const inr = (n) => (n == null ? "" : `₹${Number(n).toLocaleString("en-IN")}`);

const TONE = { red: "bg-red-600 text-white", amber: "bg-amber-400 text-amber-950", calm: "bg-stone-900/75 text-white" };

export function SaveButton({ deal, className = "" }) {
  const { has, toggle } = useSaved();
  const on = has(deal.id);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${on ? "Remove from saved" : "Save"}: ${deal.name}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggle(deal.id);
      }}
      className={`grid size-9 place-items-center rounded-full bg-white/95 shadow ring-1 ring-black/5 transition active:scale-90 ${className}`}
    >
      <svg viewBox="0 0 24 24" className={`size-5 transition ${on ? "scale-110 fill-rose-500 stroke-rose-500" : "fill-none stroke-stone-600"}`} strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 5 6.3 5c2 0 3.5 1 4.2 2.2h3C14.2 6 15.7 5 17.7 5 21 5 23.1 8.4 21.6 11.8 19.5 16.4 12 21 12 21z" />
      </svg>
    </button>
  );
}

export function ShareButton({ deal, shop, className = "", label = false }) {
  return (
    <button
      type="button"
      aria-label={`Share: ${deal.name}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const url = `${location.origin}/nearby/shop/${shop.slug}`;
        shareOut({ title: `${deal.name} · ${shop.name}`, text: shareText(deal, shop, url), url });
      }}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full bg-white/95 text-sm font-semibold text-stone-700 shadow ring-1 ring-black/5 transition active:scale-95 ${label ? "px-3 py-1.5" : "size-9"} ${className}`}
    >
      <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13" />
      </svg>
      {label && "Share"}
    </button>
  );
}

/** The photo box: the product photo, or a soft colour with its category icon. */
export function Photo({ d, className = "" }) {
  const cat = d.category ? categoryById(d.category) : null;
  return (
    <div className={`relative overflow-hidden bg-gradient-to-br from-amber-100 via-rose-100 to-sky-100 ${className}`}>
      {d.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.imageUrl} alt={d.name} loading="lazy" className="size-full object-cover" />
      ) : (
        <div className="grid size-full place-items-center text-5xl opacity-80" aria-hidden="true">{cat?.emoji || "🏷️"}</div>
      )}
      {d.percent != null && <span className="absolute top-2 left-2 rounded-full bg-red-600 px-2.5 py-1 text-xs font-extrabold text-white shadow">{d.percent}% OFF</span>}
    </div>
  );
}

export function TimeChip({ d, className = "" }) {
  const t = endsIn(d.endsAt);
  return <span suppressHydrationWarning className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${TONE[t.tone]} ${className}`}>{t.tone === "red" ? "⏰ " : ""}{t.label}</span>;
}

export function Price({ d, big = false }) {
  const save = savings(d);
  return (
    <p className="flex flex-wrap items-baseline gap-x-1.5">
      {d.newPrice != null && <b className={big ? "text-xl" : "text-base"}>{inr(d.newPrice)}</b>}
      {d.oldPrice != null && <s className="text-sm text-stone-500">{inr(d.oldPrice)}</s>}
      {save != null && big && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-800">Save {inr(save)}</span>}
    </p>
  );
}

/** A product in a sideways strip on the home screen. */
export function DealTile({ d }) {
  return (
    <div className="relative w-44 shrink-0 snap-start overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200">
      <Link href={`/nearby/shop/${d.shop.slug}`} className="block active:opacity-90">
        <div className="relative">
          <Photo d={d} className="aspect-square" />
          <TimeChip d={d} className="absolute bottom-2 left-2" />
          {isNew(d.addedAt) && <span className="absolute right-2 bottom-2 rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-extrabold text-white">NEW</span>}
        </div>
        <div className="space-y-0.5 p-2.5">
          <p className="truncate text-sm font-semibold">{d.name}</p>
          <Price d={d} />
          <p className="truncate text-xs text-stone-500">
            🏪 {d.shop.name}
            {d.shop.distanceKm != null ? ` · ${fmtKm(d.shop.distanceKm)}` : ""}
          </p>
        </div>
      </Link>
      <SaveButton deal={d} className="absolute top-2 right-2" />
    </div>
  );
}

/** A product in the Saved list: photo on the left, details and buttons on the right. */
export function SavedRow({ d }) {
  return (
    <div className="flex gap-3 rounded-2xl bg-white p-3 shadow-sm ring-1 ring-stone-200">
      <Link href={`/nearby/shop/${d.shop.slug}`} className="w-28 shrink-0">
        <Photo d={d} className="aspect-square rounded-xl" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <Link href={`/nearby/shop/${d.shop.slug}`} className="min-w-0">
          <p className="line-clamp-2 font-semibold">{d.name}</p>
          <Price d={d} big />
          <p className="mt-0.5 truncate text-xs text-stone-500">🏪 {d.shop.name}{d.shop.area ? ` · ${d.shop.area}` : ""}</p>
        </Link>
        <div className="mt-auto flex items-center gap-2 pt-2">
          <TimeChip d={d} />
          <span className="ml-auto" />
          <ShareButton deal={d} shop={d.shop} className="!bg-stone-100" />
          <SaveButton deal={d} className="!bg-stone-100" />
        </div>
      </div>
    </div>
  );
}

/** A product on a shop's own page. */
export function ProductCard({ d, shop }) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-stone-200">
      <div className="relative">
        <Photo d={d} className="aspect-[4/3]" />
        <TimeChip d={d} className="absolute bottom-2 left-2" />
        <SaveButton deal={d} className="absolute top-2 right-2" />
      </div>
      <div className="space-y-1 p-3">
        <p className="line-clamp-2 leading-snug font-semibold">{d.name}</p>
        <Price d={d} big />
        <div className="pt-1">
          <ShareButton deal={d} shop={shop} label className="!bg-stone-100" />
        </div>
      </div>
    </div>
  );
}
