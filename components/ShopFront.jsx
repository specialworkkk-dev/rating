"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { fillNb } from "@/lib/nearbyLang";
import { useNb } from "@/components/NbLang";
import { useBackLayers } from "@/components/useBackLayers";

/**
 * The photo of the shop front, so a customer who has walked to the street knows which door to enter.
 * Tap it to see the whole picture big. Shows nothing when the shop has not added one.
 */
export default function ShopFront({ url, name = "", className = "", caption = true }) {
  const { t } = useNb();
  const [big, setBig] = useState(false);
  const box = useRef(null);
  useBackLayers(big ? 1 : 0, () => setBig(false)); // the phone's Back button closes the big photo, not the page
  useEffect(() => {
    if (!big) return;
    const from = document.activeElement;
    box.current?.focus();
    // Heard first, and kept: Escape closes the photo only, not the product under it.
    const key = (e) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setBig(false);
    };
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      from?.focus?.({ preventScroll: true });
    };
  }, [big]);
  if (!url) return null;
  return (
    <>
      <button type="button" onClick={() => setBig(true)} className={`group relative block w-full overflow-hidden rounded-2xl bg-stone-200 text-left shadow-md ring-2 ring-white active:scale-[0.99] ${className}`} aria-label={fillNb(t.photoAria, { name: name || "—" })}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt={name ? `${name}, ${t.shopFront}` : t.shopFront} loading="lazy" decoding="async" className="aspect-[16/9] w-full object-cover" />
        {caption && (
          <span className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent px-3 pt-8 pb-2 text-xs font-extrabold text-white">
            <span>{t.lookFor}</span>
            <span className="rounded-full bg-white/25 px-2 py-0.5 backdrop-blur">{t.tapEnlarge}</span>
          </span>
        )}
      </button>
      {big && createPortal(
        <div ref={box} tabIndex={-1} data-big-photo role="dialog" aria-modal="true" aria-label={t.shopPhotoAria} className="nb-fade outline-none fixed inset-0 z-[60] grid place-items-center bg-black/85 p-3" onClick={() => setBig(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={name ? `${name}, ${t.shopFront}` : t.shopFront} className="max-h-[88dvh] max-w-full rounded-xl object-contain shadow-2xl" />
          <button type="button" aria-label={t.closePhoto} className="absolute top-3 right-3 grid size-10 place-items-center rounded-full bg-white text-lg font-bold shadow active:scale-90">✕</button>
        </div>,
        document.querySelector(".nb-i18n") || document.body
      )}
    </>
  );
}
