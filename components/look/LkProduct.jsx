"use client";

import LkIcon from "@/components/look/LkIcon";
import { LkPrice } from "@/components/look/LkParts";
import { Photo } from "@/components/NearbyDeal";

/** One product in the lari owner's list, new look: a short row with the photo, the price tag, how long it runs, and the two or three things to do. OwnerProductCard keeps the behaviour. */
export default function LkProduct({ d, w, endLabel, daysLeft, onRemove, removing, removeError, ended, editing, quick, quickBusy, quickErr, sold, soldBusy, onEdit, onPhoto, children }) {
  const last = !ended && daysLeft === w.dlLastDay;
  const stats = [[w.dlStatClicks, d.stats?.clicks], [w.dlStatLikes, d.stats?.likes], [w.dlStatShares, d.stats?.shares]];
  const photo = <Photo d={d} fill pad="p-0" className="aspect-square" />;
  return (
    <li className="lk-card lk-prod" data-testid={ended ? "ended-product" : "owner-product"}>
      {d.imageUrl ? (
        <button type="button" onClick={onPhoto} className={`lk-photo ${ended ? "opacity-70 grayscale" : ""}`} aria-label={`${w.dlViewPhoto}: ${d.name}`}>{photo}</button>
      ) : (
        <span className={`lk-photo ${ended ? "opacity-70 grayscale" : ""}`}>{photo}</span>
      )}
      <div className="min-w-0 space-y-1">
        <h3 className="lk-prod-name">{d.name}</h3>
        <LkPrice d={d} />
        <p className="text-sm">
          {ended ? <b>{endLabel}</b> : <><b suppressHydrationWarning className={last ? "text-[var(--lk-red)]" : ""}>{daysLeft}</b>{!last && <span className="text-[var(--lk-soft)]"> · {endLabel}</span>}</>}
        </p>
        <ul className="lk-small flex flex-wrap gap-x-3" aria-label={w.dlStatTitle}>
          {stats.map(([label, n]) => <li key={label}><b className="text-[var(--lk-ink)] tabular-nums">{n || 0}</b> {label}</li>)}
        </ul>
      </div>
      {d.hidden && <p className="lk-note lk-all">{w.dlHidden}</p>}
      {sold?.on && <p role="status" className="lk-note lk-all" data-testid="sold-on">{sold.text}</p>}
      {sold && !editing && <button type="button" onClick={sold.flip} disabled={soldBusy} aria-label={`${sold.on ? w.dlSoldBack : w.dlSold}: ${d.name}`} className="lk-btn lk-wide lk-all mt-1.5" data-testid="sold-btn">{soldBusy ? w.dlUpSaving : sold.on ? w.dlSoldBack : w.dlSold}</button>}
      {!editing && <div className="lk-all mt-1.5 flex gap-2">
        {quick && <button type="button" onClick={quick} disabled={quickBusy} className="lk-btn lk-go min-w-0 flex-1 !px-2" data-testid={ended ? "put-back-btn" : "keep-tomorrow-btn"}>{quickBusy ? w.dlUpSaving : ended ? w.dlUpPutBack : w.dlUpKeep}</button>}
        {onEdit && (
          <button type="button" onClick={onEdit} className={`lk-btn min-w-0 ${quick ? "!px-3.5" : "flex-1"}`} data-testid="update-btn" aria-label={`${w.dlLkEdit}: ${d.name}`}>
            {!quick && <LkIcon name="edit" className="!h-5 !w-5" />}{quick ? w.dlUpdate : w.dlLkEdit}
          </button>
        )}
        <button type="button" onClick={onRemove} disabled={removing} className="lk-btn lk-danger ml-auto !px-3.5" aria-label={`${w.dlRemove} ${d.name}`} title={w.dlRemove}><LkIcon name="bin" className="!h-5 !w-5" /></button>
      </div>}
      {quickErr && <p role="alert" className="lk-note lk-note-bad lk-all" data-testid="quick-error">{quickErr}</p>}
      {removeError && <p role="alert" className="lk-note lk-note-bad lk-all">{removeError}</p>}
      {children && <div className="lk-all">{children}</div>}
    </li>
  );
}
