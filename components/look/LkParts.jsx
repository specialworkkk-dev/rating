"use client";

import Link from "next/link";
import { useEffect } from "react";
import { cardTap } from "@/components/cardTap";
import DirectionsButton from "@/components/DirectionsButton";
import LkIcon from "@/components/look/LkIcon";
import { plain } from "@/components/look/words";
import { useNb } from "@/components/NbLang";
import NearbyHours from "@/components/NearbyHours";
import { HereLine, SoldTag, useSoldToday } from "@/components/NearbyToday";
import { inr, Photo } from "@/components/NearbyDeal";
import { forgetHeading } from "@/components/nearbyRecent";
import { keepCopy } from "@/components/nearbySavedCopies";
import { openProduct, react } from "@/components/nearbyTap";
import { note, teach } from "@/components/nearbyTaste";
import { shareOut, useSaved } from "@/components/useNearbySaved";
import { endsLabel, fillNb, fmtDistT, shareDealText } from "@/lib/nearbyLang";
import { endsIn, isNew, savings, sheetShop } from "@/lib/nearbyUi";
import { freshEntry } from "@/lib/recentCore";

// The customer app's building blocks in the new look. What they do (open, save, share, count) is the same code as in the old look.

const offText = (t, d) => `${d.percent}% ${t.off}`;

/** The price on its yellow tag, the old price, and how much is off. A product with only a % off has that on the tag. */
export function LkPrice({ d, big = false, save = false }) {
  const { t } = useNb();
  const less = save ? savings(d) : null;
  return (
    <span className="lk-price">
      {d.newPrice != null ? <b className={`lk-tag ${big ? "lk-tag-big" : ""}`}>{inr(d.newPrice)}</b> : d.percent != null ? <b className={`lk-tag ${big ? "lk-tag-big" : ""}`}><span>{d.percent}%</span><span className="ml-1 font-sans text-[max(0.75rem,0.7em)]">{t.off}</span></b> : null}
      {d.oldPrice != null && <s className="lk-was">{inr(d.oldPrice)}</s>}
      {d.newPrice != null && d.percent != null && <span className="lk-off">{offText(t, d)}</span>}
      {less != null && <span className="lk-small w-full">{fillNb(t.youSave, { a: inr(less) })}</span>}
    </span>
  );
}

/** The heart: save, or take off the saved list. */
/** `fresh`: the product comes from a list just loaded (not from the copy kept on the phone, which must not renew itself). */
export function LkHeart({ deal, shop = null, fresh = false, className = "" }) {
  const { t } = useNb();
  const { has, toggle } = useSaved();
  const on = has(deal.id);
  // A saved product on screen: keep what is kept about it up to date (a new price, a new end date).
  useEffect(() => {
    if (on && fresh) keepCopy(deal, shop || deal.shop);
  }, [on, fresh, deal, shop]);
  return (
    <button type="button" aria-pressed={on} aria-label={`${on ? t.unsaveAria : t.saveAria}: ${deal.name}`} onClick={() => toggle(deal.id, deal, shop || deal.shop)} className={`lk-round ${className}`}>
      <LkIcon name="heart" />
    </button>
  );
}

export function LkShare({ deal, shop, className = "" }) {
  const { t } = useNb();
  const go = () => {
    const url = `${location.origin}/nearby/shop/${shop.slug}`;
    react(deal.id, "share");
    if (!shop.ad) teach("share", { id: deal.id, slug: shop.slug, cat: deal.category });
    note("act_share");
    shareOut({ title: `${deal.name} · ${shop.name}`, text: shareDealText(t, deal, shop, url), url, copied: t.toastCopied });
  };
  return (
    <button type="button" aria-label={`${t.shareAria}: ${deal.name}`} onClick={go} className={`lk-round ${className}`}>
      <LkIcon name="share" />
    </button>
  );
}

/** "Sold out today"; else "Ends today" (red) / "Ends tomorrow" (dark) on the photo; otherwise "New" for a product added today or yesterday. Quiet the rest of the time. */
function Flag({ d }) {
  const { t } = useNb();
  const e = endsIn(d.endsAt);
  const sold = useSoldToday(d);
  if (sold) return <span suppressHydrationWarning className="lk-flag lk-flag-sold" data-testid="sold-today">{t.soldOut}</span>;
  if (e.days <= 1) return <span suppressHydrationWarning className={`lk-flag ${e.days === 0 ? "lk-flag-today" : "lk-flag-soon"}`}>{endsLabel(t, e.days)}</span>;
  return isNew(d.addedAt) ? <span suppressHydrationWarning className="lk-flag">{plain(t.newBadge)}</span> : null;
}

/** A shop's own picture, or the first letter of its name. */
export function Face({ s, className = "" }) {
  const src = s.logoUrl || s.photoUrl;
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt="" loading="lazy" decoding="async" className={`lk-face ${className}`} />;
  return <span className={`lk-face ${className}`} aria-hidden="true">{Array.from(s.name)[0]?.toUpperCase()}</span>;
}

/** A product: photo, name, price tag, shop. The whole card opens it; the heart saves it. */
export function LkTile({ d, shop: s, wide = false, i = 0, eager = false, from = "" }) {
  const { t } = useNb();
  return (
    <article onClick={cardTap} className={`lk-card lk-tile ${wide ? "lk-tile-wide" : ""}`}>
      <button data-card-main type="button" onClick={() => openProduct({ ...d, shop: s }, s, from)} className="lk-tile-main" aria-label={`${d.name}: ${t.seeFull}`}>
        <span className="lk-photo">
          <Photo d={d} eager={eager} first={eager && i === 0} fill pad="p-0" className="aspect-square" />
          <Flag d={d} />
        </span>
        <span className="lk-two lk-tile-name">{d.name}</span>
        <span className="lk-tile-in mt-auto block"><LkPrice d={d} /></span>
        {s && (d.shop || s.distanceKm != null) && (
          <span className="lk-tile-in lk-small lk-cut mt-1.5 block w-full">
            {s.distanceKm != null ? `${fmtDistT(t, s.distanceKm)} · ` : ""}{s.name}
          </span>
        )}
      </button>
      <LkHeart deal={d} shop={s} fresh className="lk-heart" />
    </article>
  );
}

/** A product in the Saved list. */
export function LkSavedRow({ d }) {
  const { t } = useNb();
  const e = endsIn(d.endsAt);
  const sold = useSoldToday(d);
  return (
    <article onClick={cardTap} className="lk-card flex cursor-pointer gap-3 p-2.5">
      <button data-card-main type="button" onClick={() => openProduct(d, d.shop)} className="lk-photo !w-28 shrink-0 self-start" aria-label={`${d.name}: ${t.seeFull}`}>
        <Photo d={d} fill pad="p-0" className="aspect-square" />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="lk-two font-bold">{d.name}</p>
        <LkPrice d={d} />
        <p className="lk-small lk-cut">{d.shop.distanceKm != null ? `${fmtDistT(t, d.shop.distanceKm)} · ` : ""}{d.shop.name}</p>
        <div className="mt-auto flex items-center gap-2">
          <span suppressHydrationWarning data-testid={sold ? "sold-today" : undefined} className={`text-sm font-bold ${!sold && e.days <= 1 ? "text-[var(--lk-red)]" : "text-[var(--lk-soft)]"}`}>{sold ? t.soldOut : endsLabel(t, e.days)}</span>
          <LkShare deal={d} shop={d.shop} className="ml-auto" />
          <LkHeart deal={d} className="lk-heart !static" />
        </div>
      </div>
    </article>
  );
}

const Directions = ({ s, deal = null, best = null, testid, className = "" }) => {
  const { t } = useNb();
  if (!Number.isFinite(s.lat) || !Number.isFinite(s.lng)) return <span />;
  return (
    <DirectionsButton shop={s} deal={deal} best={best} className={`lk-btn lk-go ${className}`} testid={testid}>
      <LkIcon name="go" />{plain(t.directions)}
    </DirectionsButton>
  );
};

/** A shop in the list: who and how far, its products side by side, and the way there. */
export function LkShopCard({ s, info, boxRef, sponsor, onTap }) {
  const { t } = useNb();
  const n = s.deals.length;
  const facts = [s.distanceKm != null ? fmtDistT(t, s.distanceKm) : "", s.area].filter(Boolean).join(" · ");
  return (
    <article ref={boxRef} onClick={cardTap} onClickCapture={onTap} data-sponsored={sponsor ? "1" : undefined} className={`lk-card lk-shop ${sponsor ? "lk-paid" : ""}`}>
      <Link data-card-main prefetch={false} href={`/nearby/shop/${s.slug}`} data-nav="forward" className="lk-shop-top">
        <Face s={s} />
        <div className="min-w-0 flex-1">
          <h2 className="lk-two">{s.name}</h2>
          <span className="lk-small lk-cut block">{facts}</span>
          <NearbyHours hours={s.hours} className="!text-[0.8125rem]" />
          <HereLine at={s.hereAt} className="!text-[0.8125rem]" />
          {(sponsor || s.popular || s.going > 0) && (
            <span className="lk-small flex flex-wrap gap-x-2 font-bold">
              {sponsor && <span className="text-[#6b5200]" data-testid="sponsored-tag">{t.sponsored}</span>}
              {s.popular && <span data-testid="popular-today">{plain(t.popularToday)}</span>}
              {s.going > 0 && <span className="text-[var(--lk-green)]" data-testid="going-today">{plain(fillNb(t.goingToday, { n: s.going }))}</span>}
            </span>
          )}
        </div>
        <LkIcon name="next" className="text-[var(--lk-soft)]" />
      </Link>
      <div className="lk-scroll lk-shop-items">
        {s.deals.map((d) => (
          <button key={d.id} type="button" onClick={() => openProduct({ ...d, shop: info }, info)} className={`lk-item ${n === 1 ? "lk-item-one" : n === 2 ? "lk-item-half" : ""}`} aria-label={`${d.name}: ${t.seeFull}`}>
            <span className="lk-photo">
              <Photo d={d} fill pad="p-0" className="aspect-square" />
              <Flag d={d} />
            </span>
            <span className="block min-w-0">
              <span className="lk-two">{d.name}</span>
              <LkPrice d={d} />
            </span>
          </button>
        ))}
      </div>
      <div className="lk-acts">
        <Directions s={info} best={s.bestPercent} testid="card-go" />
        <Link prefetch={false} href={`/nearby/shop/${s.slug}`} data-nav="forward" className="lk-btn">
          {(s.total ?? n) === 1 ? t.offerOne : fillNb(t.offersN, { n: s.total ?? n })}
        </Link>
      </div>
    </article>
  );
}

/** One clear choice for a customer who scrolls without deciding. */
export function LkPick({ pick }) {
  const { t } = useNb();
  const { shop: s, deal: d, reason } = pick;
  return (
    <section aria-label={t.pickTitle} onClick={cardTap} className="lk-card lk-pad cursor-pointer" data-testid="todays-pick">
      <h2 className="lk-h2">{t.pickTitle}</h2>
      <div className="mt-2.5 flex gap-3">
        <button data-card-main type="button" onClick={() => openProduct({ ...d, shop: s }, s)} className="lk-photo !w-28 shrink-0 self-start" aria-label={`${d.name}: ${t.seeFull}`}>
          <Photo d={d} fill className="aspect-square" pad="p-0" />
        </button>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="lk-two font-bold">{d.name}</p>
          <LkPrice d={d} />
          <p className="lk-small lk-cut">{fmtDistT(t, s.distanceKm)} · {s.name}</p>
          <NearbyHours hours={s.hours} />
          <HereLine at={s.hereAt} />
          <p className="text-sm font-bold text-[var(--lk-green)]">{plain(reason === "ending" ? t.pickEnding : t.pickNear)}</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-2.5">
        <Directions s={sheetShop(s)} deal={d} testid="pick-go" />
        <Link prefetch={false} href={`/nearby/shop/${s.slug}`} data-nav="forward" className="lk-btn">{t.pickSee}</Link>
      </div>
    </section>
  );
}

/** "You were heading to": the shop (and product) a customer set off to in the last day. */
export function LkHeading({ entries, shops, proof }) {
  const { t } = useNb();
  return (
    <section aria-label={t.recentTitle} className="space-y-2.5" data-testid="heading-back">
      {entries.map((e) => {
        const { shop: s, deal: d, ended } = freshEntry(e, shops, proof);
        return (
          <div key={e.shop.slug} onClick={cardTap} className="lk-card lk-pad cursor-pointer" data-testid="heading-entry">
            <div className="flex items-center justify-between gap-2">
              <h2 className="lk-h2">{t.recentTitle}</h2>
              <button type="button" onClick={() => forgetHeading(e.shop.slug)} aria-label={`${t.recentForget}: ${s.name}`} className="lk-round !shadow-none"><LkIcon name="close" /></button>
            </div>
            <p className="lk-cut font-bold">{s.name}{s.area ? <span className="lk-small font-normal"> · {s.area}</span> : null}</p>
            {d && (
              <button data-card-main type="button" onClick={() => openProduct({ ...d, shop: s }, s)} className="mt-2.5 flex w-full items-center gap-3 text-left" aria-label={`${d.name}: ${t.seeFull}`} data-testid="heading-product">
                <span className="lk-photo !w-20 shrink-0"><Photo d={d} fill className="aspect-square" pad="p-0" /></span>
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="lk-two font-semibold">{d.name}</span>
                  <SoldTag d={d} className="inline-block" />
                  <LkPrice d={d} />
                </span>
              </button>
            )}
            {ended && <p className="lk-note mt-2.5" data-testid="heading-ended">{t.recentGone}</p>}
            <Link prefetch={false} href={`/nearby/shop/${s.slug}`} data-nav="forward" {...(d ? {} : { "data-card-main": true })} className="lk-btn lk-go lk-wide mt-3" data-testid="heading-shop">{t.recentSee}</Link>
          </div>
        );
      })}
    </section>
  );
}
