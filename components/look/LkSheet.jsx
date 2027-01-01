"use client";

import Link from "next/link";
import LkIcon from "@/components/look/LkIcon";
import { Face, LkHeart, LkPrice, LkShare } from "@/components/look/LkParts";
import { plain } from "@/components/look/words";
import { useNb } from "@/components/NbLang";
import { RemindButton } from "@/components/NearbyAlerts";
import { Photo } from "@/components/NearbyDeal";
import { HereLine, SoldNote } from "@/components/NearbyToday";
import { rememberHeading } from "@/components/nearbyRecent";
import { mapsUrl, tap } from "@/components/nearbyTap";
import ReportProblem from "@/components/ReportProblem";
import ShopFront from "@/components/ShopFront";
import { categoryById } from "@/lib/dealsCore";
import { endsLabel, fillNb, fmtDistT } from "@/lib/nearbyLang";
import { endsIn } from "@/lib/nearbyUi";

/** One product, open, in the new look. ProductSheet keeps all the behaviour (back button, swipe, focus, counting); this only draws it. */
export default function LkSheet({ d, s, till, tel, canGo, overlay, dialog, closeBtn, onClose, onShop, onPreview, onPreviewAgain, report = false, children }) {
  const { t, lang } = useNb();
  const cat = d.category ? categoryById(d.category) : null;
  const ends = endsIn(d.endsAt);
  const href = `/nearby/shop/${s.slug}`;
  const toShop = (e) => onShop(e, href);
  return (
    <div ref={overlay} className="nb-fade fixed inset-0 z-50 flex items-end justify-center bg-stone-900/60" onClick={(e) => e.target === e.currentTarget && onClose(e)}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label={d.name} className="nb-sheet lk lk-sheet">
        <div className="lk-sheet-bar">
          <div>
            <button ref={closeBtn} type="button" onClick={onClose} aria-label={t.close} className="lk-round mr-auto"><LkIcon name="close" /></button>
            <LkShare deal={d} shop={s} />
            <LkHeart deal={d} shop={s} className="lk-heart !static" />
          </div>
        </div>
        <div data-sheet-bar><Photo d={d} full fill pad="p-0" className="lk-sheet-photo" /></div>

        <div className="space-y-4 px-4 pt-4 pb-5">
          <div className="space-y-2">
            <h2 className="text-xl leading-snug font-extrabold break-words">{d.name}</h2>
            <LkPrice d={d} big save />
            <p className="lk-row flex-wrap text-[0.9375rem]">
              <LkIcon name="clock" className="!h-5 !w-5 text-[var(--lk-soft)]" />
              <b suppressHydrationWarning className={ends.days <= 1 ? "text-[var(--lk-red)]" : ""}>{endsLabel(t, ends.days)}</b>
              <span className="text-[var(--lk-soft)]">{t.validTill} {till}</span>
            </p>
            <SoldNote d={d} className="lk-note" />
            {cat && <p className="lk-small">{cat.emoji} {cat[lang] || cat.en}</p>}
          </div>

          <Link prefetch={false} href={href} onClick={toShop} className="lk-card flex items-center gap-3 p-3">
            <Face s={s} />
            <span className="min-w-0 flex-1">
              <b className="lk-two">{s.name}</b>
              <span className="lk-small lk-cut block">{s.distanceKm != null ? `${fillNb(t.away, { d: fmtDistT(t, s.distanceKm) })} · ` : ""}{s.area}</span>
              <HereLine at={s.hereAt} className="!text-[0.8125rem]" />
            </span>
            <span className="shrink-0 text-sm font-bold text-[var(--lk-green)]">{t.allOffers}</span>
          </Link>
          {s.photoUrl && <ShopFront url={s.photoUrl} name={s.name} />}
          {onPreviewAgain && <button type="button" onClick={onPreviewAgain} className="lk-text mx-auto block text-[var(--lk-green)]" data-testid="walk-again">{t.walkAgain}</button>}
          <RemindButton deal={d} />
          <p className="lk-small text-center">{t.confirmShop}</p>
          {report && <ReportProblem key={d.id} slug={s.slug} deal={d} />}
        </div>

        <div data-sheet-actions className="lk-sheet-acts">
          {onPreview ? (
            <button type="button" onClick={onPreview} className="lk-btn lk-go lk-big" data-testid="directions-preview"><LkIcon name="go" />{plain(t.directions)}</button>
          ) : canGo ? (
            <a href={mapsUrl(s.lat, s.lng)} target="_blank" rel="noopener noreferrer" onClick={() => { tap(s.slug, "directions", s, d); rememberHeading(s, d); }} className="lk-btn lk-go lk-big"><LkIcon name="go" />{plain(t.directions)}</a>
          ) : (
            <Link prefetch={false} href={href} onClick={toShop} className="lk-btn lk-go lk-big">{t.openShop}</Link>
          )}
          {tel ? <a href={tel} onClick={() => tap(s.slug, "call", s)} className="lk-btn lk-big"><LkIcon name="phone" />{plain(t.call)}</a> : <span className="lk-btn lk-big" aria-disabled="true">{plain(t.noPhone)}</span>}
        </div>
      </div>
      {children}
    </div>
  );
}
