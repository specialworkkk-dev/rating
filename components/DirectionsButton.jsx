"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import WalkGuide from "@/components/WalkGuide";
import { useBackLayers } from "@/components/useBackLayers";
import { useNb } from "@/components/NbLang";
import { loadGuideFlags, setWalkSkipped, walkSkipped } from "@/components/nearbyGuide";
import { mapsUrl, tap } from "@/components/nearbyTap";
import { rememberHeading } from "@/components/nearbyRecent";

/**
 * A Directions button outside the product sheet (the shop's page, a shop card, today's pick): the walk preview first, like in the sheet, then
 * Google Maps. Straight to Maps when the admin has the preview off, or this phone chose "Skip preview".
 * `walkOn`: the admin's switch when the page already knows it; otherwise it is asked for on the tap (and kept, see loadGuideFlags).
 * `again`: also offer "Show the walk preview" to a phone that skipped it.
 */
export default function DirectionsButton({ shop, deal = null, best = null, walkOn = null, again = false, className = "", testid, children }) {
  const { t } = useNb();
  const [walk, setWalk] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const busy = useRef(false);
  useBackLayers(walk ? 1 : 0, () => setWalk(false)); // the phone's Back button closes the preview, not the page
  useEffect(() => setSkipped(walkSkipped()), []);
  useEffect(() => {
    if (!walk) return;
    const prev = document.body.style.overflow;
    const from = document.activeElement;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      from?.focus?.({ preventScroll: true });
    };
  }, [walk]);

  const url = mapsUrl(shop.lat, shop.lng);
  const count = () => {
    tap(shop.slug, "directions", shop, deal);
    rememberHeading(shop, deal);
  };
  const press = async (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || walkOn === false || walkSkipped()) return count(); // the link itself opens Maps
    e.preventDefault();
    if (walkOn) return setWalk(true);
    if (busy.current) return;
    busy.current = true;
    const flags = await loadGuideFlags();
    busy.current = false;
    if (flags.walk) return setWalk(true);
    count();
    const tab = window.open(url, "_blank");
    if (tab) tab.opener = null;
    else location.href = url;
  };

  return (
    <>
      <a href={url} target="_blank" rel="noopener noreferrer" onClick={press} className={className} data-testid={testid}>
        {children}
      </a>
      {again && walkOn && skipped && (
        <button type="button" onClick={() => { setWalkSkipped(false); setSkipped(false); setWalk(true); }} className="order-last col-span-full mx-auto block min-h-9 text-sm font-bold text-emerald-800 underline" data-testid="walk-again">{t.walkAgain}</button>
      )}
      {walk && createPortal(
        // (a tap inside must not count as a tap on the card the button sits in)
        <div onClick={(e) => e.stopPropagation()}>
          <WalkGuide
            deal={deal}
            shop={shop}
            best={best}
            onClose={() => setWalk(false)}
            onSkip={() => {
              setWalkSkipped(true);
              setSkipped(true);
              setWalk(false);
            }}
          />
        </div>,
        document.querySelector(".nb-i18n") || document.body
      )}
    </>
  );
}
