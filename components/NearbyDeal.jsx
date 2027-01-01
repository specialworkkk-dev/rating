"use client";

import { cardTap } from "@/components/cardTap";
import { categoryById } from "@/lib/dealsCore";
import { endsLabel, fillNb, fmtDistT, shareDealText } from "@/lib/nearbyLang";
import { useNb } from "@/components/NbLang";
import { useEffect, useState } from "react";
import { endsIn, isNew, savings } from "@/lib/nearbyUi";
import { thumbUrl } from "@/lib/thumbCore";
import { openProduct, react } from "@/components/nearbyTap";
import { note, teach } from "@/components/nearbyTaste";
import { keepCopy } from "@/components/nearbySavedCopies";
import { shareOut, useSaved } from "@/components/useNearbySaved";
import { useSoldToday } from "@/components/NearbyToday";
import { LkSavedRow, LkTile } from "@/components/look/LkParts";

export const inr = (n) => (n == null ? "" : `₹${Number(n).toLocaleString("en-IN")}`);

/** A soft colour per category, for the icon tiles and for products that have no photo. */
export const CAT_TINT = {
  food: "from-orange-100 to-amber-50",
  vegetables: "from-lime-100 to-green-50",
  sweets: "from-pink-100 to-rose-50",
  grocery: "from-lime-100 to-emerald-50",
  fashion: "from-fuchsia-100 to-purple-50",
  electronics: "from-sky-100 to-indigo-50",
  beauty: "from-rose-100 to-pink-50",
  home: "from-amber-100 to-yellow-50",
  health: "from-teal-100 to-cyan-50",
  kids: "from-yellow-100 to-orange-50",
  other: "from-stone-100 to-stone-50",
};

const TONE = { red: "bg-red-600 text-white", amber: "bg-amber-400 text-amber-950", calm: "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" };

function Heart({ on, pop = 0 }) {
  return (
    <svg viewBox="0 0 24 24" className={`size-5 transition ${on ? "fill-rose-500 stroke-rose-500" : "fill-none stroke-stone-600"}${on && pop ? " nb-pop" : ""}`} strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 5 6.3 5c2 0 3.5 1 4.2 2.2h3C14.2 6 15.7 5 17.7 5 21 5 23.1 8.4 21.6 11.8 19.5 16.4 12 21 12 21z" />
    </svg>
  );
}

/** The round heart on a photo. */
export function SaveButton({ deal, shop = null, className = "" }) {
  const { t } = useNb();
  const { has, toggle } = useSaved();
  const on = has(deal.id);
  const [pop, setPop] = useState(0); // counts the taps that SAVED it, so the heart pops only then (not when the page opens already saved)
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${on ? t.unsaveAria : t.saveAria}: ${deal.name}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!on) setPop((n) => n + 1);
        toggle(deal.id, deal, shop || deal.shop);
      }}
      className={`nb-hit grid size-10 place-items-center rounded-full bg-white/95 shadow ring-1 ring-black/5 transition active:scale-90 ${className}`}
    >
      <Heart on={on} pop={pop} />
    </button>
  );
}

/** The green "SAVE" button under a product (turns into "SAVED" once tapped), like an "ADD" button in a shopping app. */
export function SavePill({ deal, shop = null }) {
  const { t } = useNb();
  const { has, toggle } = useSaved();
  const on = has(deal.id);
  const [pop, setPop] = useState(0);
  // A saved product on screen: keep what is kept about it up to date (a new price, a new end date).
  useEffect(() => {
    if (on) keepCopy(deal, shop || deal.shop);
  }, [on, deal, shop]);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${on ? t.unsaveAria : t.saveAria}: ${deal.name}`}
      onClick={() => {
        if (!on) setPop((n) => n + 1);
        toggle(deal.id, deal, shop || deal.shop);
      }}
      className={`nb-hit min-h-9 shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-extrabold tracking-wide uppercase transition active:scale-90 ${on ? "bg-emerald-700 text-white" : "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600"}${on && pop ? " nb-pop" : ""}`}
    >
      {on ? t.savedOk : t.save}
    </button>
  );
}

export function ShareButton({ deal, shop, className = "", label = false }) {
  const { t } = useNb();
  return (
    <button
      type="button"
      aria-label={`${t.shareAria}: ${deal.name}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const url = `${location.origin}/nearby/shop/${shop.slug}`;
        react(deal.id, "share");
        if (!shop.ad) teach("share", { id: deal.id, slug: shop.slug, cat: deal.category });
        note("act_share");
        shareOut({ title: `${deal.name} · ${shop.name}`, text: shareDealText(t, deal, shop, url), url, copied: t.toastCopied });
      }}
      className={`nb-hit inline-flex items-center justify-center gap-1.5 rounded-full bg-white/95 text-sm font-semibold text-stone-700 shadow ring-1 ring-black/5 transition active:scale-95 ${label ? "px-3 py-1.5" : "size-10"} ${className}`}
    >
      <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13" />
      </svg>
      {label && t.share}
    </button>
  );
}

/** The "20% OFF" ribbon. */
export function OffBadge({ percent, className = "" }) {
  const { t } = useNb();
  if (percent == null) return null;
  return (
    <span className={`nb-badge-in absolute top-0 left-2 z-10 rounded-b-lg bg-blue-600 px-2 pt-1.5 pb-2.5 text-center text-xs leading-[1.15] font-black tracking-wide text-white uppercase shadow [clip-path:polygon(0_0,100%_0,100%_100%,50%_86%,0_100%)] ${className}`}>
      <span className="block text-sm">{percent}%</span>{t.off}
    </span>
  );
}

/**
 * The photo box. The WHOLE product is shown (never cropped): the photo sits inside the box at its own shape, on a soft
 * colour. `fill` adds a blurred copy behind it so a wide or tall photo doesn't leave plain bars. Lists show the photo's
 * small copy; `full` (the opened product) shows the photo itself.
 */
export function Photo({ d, className = "", fill = false, pad = "p-2", eager = false, first = false, zoom = false, full = false }) {
  const sold = useSoldToday(d);
  const cat = d.category ? categoryById(d.category) : null;
  const small = thumbUrl(d.imageUrl);
  const [broken, setBroken] = useState(null); // the small copy that would not load: the photo itself is shown instead
  const usable = small && small !== broken ? small : null;
  const src = full ? d.imageUrl : usable || d.imageUrl;
  const failed = () => {
    if (usable && src === usable) setBroken(usable);
  };
  return (
    <div className={`relative overflow-hidden bg-gradient-to-b ${d.category && CAT_TINT[d.category] ? CAT_TINT[d.category] : "from-stone-100 to-white"}${sold ? " opacity-60 grayscale" : ""} ${className}`}>
      {d.imageUrl ? (
        <>
          {/* the blurred copy is the small one: never a second big download */}
          {fill && <span aria-hidden="true" className="absolute inset-0 scale-125 bg-cover bg-center opacity-60 blur-xl" style={{ backgroundImage: `url("${usable || d.imageUrl}")` }} />}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} onError={failed} ref={(el) => el && el.complete && el.naturalWidth === 0 && failed()} alt={d.name} loading={eager ? "eager" : "lazy"} fetchPriority={first ? "high" : undefined} decoding="async" className={`relative size-full object-contain ${pad}${zoom ? " transition duration-300 ease-out group-hover:scale-[1.06]" : ""}`} />
        </>
      ) : (
        <div className="grid size-full place-items-center text-6xl" aria-hidden="true">{cat?.emoji || "🏷️"}</div>
      )}
    </div>
  );
}

export function TimeChip({ d, className = "" }) {
  const { t } = useNb();
  const e = endsIn(d.endsAt);
  const sold = useSoldToday(d);
  return <span suppressHydrationWarning data-testid={sold ? "sold-today" : undefined} className={`inline-block rounded-md px-1.5 py-0.5 text-xs font-extrabold tracking-wide uppercase ${sold ? "bg-stone-900 text-white" : TONE[e.tone]} ${className}`}>{sold ? t.soldOut : `${e.tone === "red" ? "⏰ " : ""}${endsLabel(t, e.days)}`}</span>;
}

export function Price({ d, big = false }) {
  const { t } = useNb();
  const save = savings(d);
  return (
    <p className="tabular-nums flex flex-wrap items-baseline gap-x-1.5">
      {d.newPrice != null && <b className={big ? "text-2xl" : "text-base font-extrabold text-stone-900"}>{inr(d.newPrice)}</b>}
      {d.oldPrice != null && <s className={`text-stone-500 ${big ? "text-base" : "text-xs"}`}>{inr(d.oldPrice)}</s>}
      {save != null && big && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-800">{fillNb(t.youSave, { a: inr(save) })}</span>}
    </p>
  );
}

/**
 * A product card (home strips, shop page). Tapping it opens the full-product view; the green button saves it.
 * `shop` is needed only where the product does not carry its shop (the shop's own page).
 */
export function DealTile({ d, shop, wide = false, i = 0, eager = false, from = "" }) {
  const { t, look } = useNb();
  const s = d.shop || shop;
  const full = { ...d, shop: s };
  if (look) return <LkTile d={d} shop={s} wide={wide} i={i} eager={eager} from={from} />;
  return (
    <article onClick={cardTap} style={{ "--i": i }} className={`${i < 6 ? "nb-rise " : ""}nb-card group flex cursor-pointer flex-col p-2 ${wide ? "w-full" : "w-[11.75rem] shrink-0 snap-start lg:w-auto"}`}>
      <button data-card-main type="button" onClick={() => openProduct(full, s, from)} className="block w-full text-left active:scale-[0.98]" aria-label={`${d.name}: ${t.seeFull}`}>
        <div className="nb-photo relative ring-1 ring-stone-100">
          <OffBadge percent={d.percent} />
          <Photo d={d} eager={eager} first={eager && i === 0} fill zoom pad="p-1" className="nb-photo aspect-[4/5]" />
          {isNew(d.addedAt) && <span suppressHydrationWarning className="absolute right-1.5 bottom-1.5 rounded-md bg-emerald-700 px-1.5 py-0.5 text-xs font-black text-white">{t.newBadge}</span>}
        </div>
        <div className="mt-1.5">
          <TimeChip d={d} />
          <p className="nb-t-body mt-1 line-clamp-2 min-h-[2.55rem] font-semibold">{d.name}</p>
          {s && (
            <p className="nb-t-meta truncate">
              {s.name}
              {s.distanceKm != null ? ` · ${fmtDistT(t, s.distanceKm)}` : ""}
            </p>
          )}
        </div>
      </button>
      <div className="mt-auto flex flex-wrap items-end justify-between gap-1.5 pt-2">
        <Price d={d} />
        <SavePill deal={d} shop={s} />
      </div>
    </article>
  );
}

/** A product in the Saved list. */
export function SavedRow({ d }) {
  const { t, look } = useNb();
  if (look) return <LkSavedRow d={d} />;
  return (
    <div onClick={cardTap} className="nb-card flex cursor-pointer gap-3 p-3">
      <button data-card-main type="button" onClick={() => openProduct(d, d.shop)} className="relative w-28 shrink-0" aria-label={`${d.name}: ${t.seeFull}`}>
        <OffBadge percent={d.percent} />
        <Photo d={d} className="nb-photo aspect-square" />
      </button>
      <div className="flex min-w-0 flex-1 flex-col">
        <button type="button" onClick={() => openProduct(d, d.shop)} className="min-w-0 text-left">
          <p className="line-clamp-2 font-semibold">{d.name}</p>
          <Price d={d} big />
          <p className="mt-0.5 truncate text-xs text-stone-500">{d.shop.name}{d.shop.area ? ` · ${d.shop.area}` : ""}</p>
        </button>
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

/** Kept for the shop page's own list. */
export const ProductCard = DealTile;

