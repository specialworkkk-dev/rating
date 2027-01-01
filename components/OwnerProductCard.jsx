"use client";

import { useEffect, useRef, useState } from "react";
import { OffBadge, Photo } from "@/components/NearbyDeal";
import LkProduct from "@/components/look/LkProduct";
import ProductUpdate from "@/components/ProductUpdate";
import { useBackLayers } from "@/components/useBackLayers";
import { categoryById, istToday } from "@/lib/dealsCore";

const nextDay = (key) => new Date(Date.parse(`${key}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

const inr = (n) => (n == null ? "" : `₹${Number(n).toLocaleString("en-IN")}`);
const fill = (text, vars) => Object.entries(vars).reduce((t, [k, v]) => t.replaceAll(`{${k}}`, v), text);

/** The photo at full size, on a dark screen: tap anywhere, press Escape or tap Close to leave. */
function Viewer({ d, w, onClose }) {
  const closeRef = useRef(null);
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    closeRef.current?.focus();
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = was;
    };
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={d.name} className="fixed inset-0 z-[70] flex flex-col bg-black/95 p-3" onClick={onClose} data-testid="photo-viewer">
      <div className="flex items-center gap-3 text-white">
        <p className="min-w-0 flex-1 truncate font-semibold">{d.name}</p>
        <button ref={closeRef} type="button" onClick={onClose} className="rounded-full bg-white/15 px-4 py-2 text-sm font-semibold">
          {w.dlClose}
        </button>
      </div>
      <div className="grid min-h-0 flex-1 place-items-center py-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={d.imageUrl} alt={d.name} className="max-h-full max-w-full rounded-xl object-contain" />
      </div>
    </div>
  );
}

/** ❤️ likes · ↗️ shares · 👆 clicks of one product, as three small tiles. */
function StatTiles({ s, w }) {
  const items = [
    ["❤️", s?.likes || 0, w.dlStatLikes],
    ["↗️", s?.shares || 0, w.dlStatShares],
    ["👆", s?.clicks || 0, w.dlStatClicks],
  ];
  return (
    <ul className="grid grid-cols-3 gap-2" aria-label={w.dlStatTitle}>
      {items.map(([icon, n, label]) => (
        <li key={label} className="rounded-xl bg-stone-50 px-2 py-2 text-center ring-1 ring-stone-200">
          <p className="text-lg leading-none font-extrabold tabular-nums">
            <span aria-hidden="true" className="mr-0.5 text-base">{icon}</span>
            {n}
          </p>
          <p className="mt-1 truncate text-[11px] font-medium text-stone-600 capitalize">{label}</p>
        </li>
      ))}
    </ul>
  );
}

/**
 * One product as the owner sees it: the same look customers get (whole photo, ribbon, prices), then how long it runs,
 * what customers did with it, and Remove.
 */
export default function OwnerProductCard({ d, w, endLabel, daysLeft, onRemove, removing, removeError = null, ended = false, update = null, look = false }) {
  const [open, setOpen] = useState(false);
  useBackLayers(open ? 1 : 0, () => setOpen(false)); // the phone's Back button closes the photo, not the page
  const [editing, setEditing] = useState(false);
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickErr, setQuickErr] = useState(null);
  const [soldBusy, setSoldBusy] = useState(false);
  const sold = ended ? null : update?.sold; // lari wala, while the admin has it on: "Sold out today"
  async function flipSold() {
    setSoldBusy(true);
    setQuickErr(null);
    const out = await sold.set(!sold.on);
    setSoldBusy(false);
    if (out) setQuickErr(out);
  }
  const today = update?.minEnds;
  const endDay = istToday(new Date(d.endsAt));
  const tomorrow = today ? nextDay(today) : null;
  // One tap, same prices: a live product that ends today carries on tomorrow; an ended one is put back for today.
  const quickEnd = !update ? null : ended ? today : endDay <= today && tomorrow <= update.maxEnds ? tomorrow : null;
  // Saved: close the panel (the card may already be gone: an ended product moves up to the live list).
  const saveUpdate = async (body) => {
    const out = await update.onSave(body);
    if (!out) setEditing(false);
    return out;
  };
  async function quick() {
    setQuickBusy(true);
    setQuickErr(null);
    const out = await update.onSave({ keep: true, endsOn: quickEnd });
    setQuickBusy(false);
    if (out) setQuickErr(out);
  }
  const cat = d.category ? categoryById(d.category) : null;
  const save = d.oldPrice != null && d.newPrice != null && d.oldPrice > d.newPrice ? d.oldPrice - d.newPrice : null;
  if (look)
    return (
      <LkProduct {...{ d, w, endLabel, daysLeft, onRemove, removing, removeError, ended, editing, quickBusy, quickErr, soldBusy }} sold={sold && { on: sold.on, flip: flipSold, text: endDay <= today ? w.dlSoldLast : w.dlSoldOn }} quick={quickEnd ? quick : null} onEdit={update ? () => setEditing(true) : null} onPhoto={() => setOpen(true)}>
        {update && editing && <ProductUpdate d={d} w={w} lang={update.lang} ended={ended} minEnds={update.minEnds} maxEnds={update.maxEnds} price={update.price} categories={update.categories} onSave={saveUpdate} onClose={() => setEditing(false)} />}
        {open && d.imageUrl && <Viewer d={d} w={w} onClose={() => setOpen(false)} />}
      </LkProduct>
    );
  const photo = <Photo d={d} full fill className="aspect-[4/3] w-full" pad="p-3" />;
  return (
    <li className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200" data-testid={ended ? "ended-product" : "owner-product"}>
      <div className={`relative ${ended ? "opacity-70 grayscale" : ""}`}>
        <OffBadge percent={d.percent} />
        {d.imageUrl ? (
          <button type="button" onClick={() => setOpen(true)} className="block w-full cursor-zoom-in" aria-label={`${w.dlViewPhoto}: ${d.name}`}>
            {photo}
            <span aria-hidden="true" className="absolute right-2 bottom-2 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-white">⤢ {w.dlViewPhoto}</span>
          </button>
        ) : (
          photo
        )}
      </div>
      <div className="space-y-3 p-4">
        <div>
          <h3 className="text-base leading-snug font-bold break-words">
            {cat ? <span aria-hidden="true">{cat.emoji} </span> : null}
            {d.name}
          </h3>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            {d.newPrice != null && <b className="text-2xl font-extrabold tabular-nums">{inr(d.newPrice)}</b>}
            {d.oldPrice != null && <s className="text-sm text-muted tabular-nums">{inr(d.oldPrice)}</s>}
            {d.percent != null && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-800">{fill(w.dlOff, { n: d.percent })}</span>}
            {save != null && <span className="text-xs font-medium text-stone-600">{fill(w.dlSave, { a: inr(save) })}</span>}
          </p>
        </div>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
          <span className="rounded-full bg-stone-100 px-2.5 py-1 font-medium text-stone-700">📅 {endLabel}</span>
          {ended ? (
            <span className="rounded-full bg-stone-200 px-2.5 py-1 font-semibold text-stone-700">{w.dlEnded}</span>
          ) : (
            <span suppressHydrationWarning className="rounded-full bg-sky-50 px-2.5 py-1 font-semibold text-sky-800">{daysLeft}</span>
          )}
        </p>
        <StatTiles s={d.stats} w={w} />
        {d.hidden && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">{w.dlHidden}</p>}
        {sold?.on && <p role="status" className="rounded-xl bg-stone-900 px-3 py-2 text-xs font-semibold text-white" data-testid="sold-on">{endDay <= today ? w.dlSoldLast : w.dlSoldOn}</p>}
        {sold && !editing && (
          <button type="button" onClick={flipSold} disabled={soldBusy} aria-label={`${sold.on ? w.dlSoldBack : w.dlSold}: ${d.name}`} className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm font-semibold hover:bg-stone-50 disabled:opacity-60" data-testid="sold-btn">
            {soldBusy ? w.dlUpSaving : sold.on ? w.dlSoldBack : w.dlSold}
          </button>
        )}
        {update && !editing && (
          <div className="flex flex-wrap gap-2">
            {quickEnd && (
              <button type="button" onClick={quick} disabled={quickBusy} className="flex-1 rounded-xl bg-ink px-3 py-2 text-sm font-bold text-white disabled:opacity-60" data-testid={ended ? "put-back-btn" : "keep-tomorrow-btn"}>
                {quickBusy ? w.dlUpSaving : ended ? w.dlUpPutBack : w.dlUpKeep}
              </button>
            )}
            <button type="button" onClick={() => setEditing(true)} className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm font-semibold hover:bg-stone-50" data-testid="update-btn" aria-label={`${w.dlUpdate} ${d.name}`}>
              ✏️ {w.dlUpdate}
            </button>
          </div>
        )}
        {quickErr && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800" data-testid="quick-error">{quickErr}</p>}
        {update && editing && <ProductUpdate d={d} w={w} lang={update.lang} ended={ended} minEnds={update.minEnds} maxEnds={update.maxEnds} price={update.price} categories={update.categories} onSave={saveUpdate} onClose={() => setEditing(false)} />}
        <button
          type="button"
          onClick={onRemove}
          disabled={removing}
          className="w-full rounded-xl border border-red-200 py-2 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
          aria-label={`${w.dlRemove} ${d.name}`}
        >
          {w.dlRemove}
        </button>
        {removeError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{removeError}</p>}
      </div>
      {open && d.imageUrl && <Viewer d={d} w={w} onClose={() => setOpen(false)} />}
    </li>
  );
}
