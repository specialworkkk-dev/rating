"use client";

import { useEffect } from "react";
import DirectionsButton from "@/components/DirectionsButton";
import { tap } from "@/components/nearbyTap";
import { pruneHeading } from "@/components/nearbyRecent";
import { teach } from "@/components/nearbyTaste";
import { pruneCopies } from "@/components/nearbySavedCopies";
import { shareOut } from "@/components/useNearbySaved";
import { istToday } from "@/lib/dealsCore";
import { shareShopText } from "@/lib/nearbyLang";
import { useNb } from "@/components/NbLang";
import LkIcon from "@/components/look/LkIcon";
import { plain } from "@/components/look/words";

/** Counts the visit, and the two big buttons: Directions (the walk preview, then Maps; `walkOn` = the admin has the preview on) and Call. */
export default function NearbyShopActions({ shop, walkOn = false, best = null, liveIds = null }) {
  const { t, look } = useNb();
  const { slug, phone, name, area } = shop;
  useEffect(() => {
    tap(slug, "open");
    teach("page", { slug });
    if (liveIds) (pruneCopies(slug, liveIds), pruneHeading(slug, liveIds));
  }, [slug]);
  // Left open overnight, this page would still show yesterday's offers: on a new day it is opened again (once the internet is really there).
  useEffect(() => {
    const day = istToday();
    let busy = false;
    const back = async () => {
      if (busy || document.visibilityState !== "visible" || istToday() === day) return;
      busy = true;
      if (await fetch("/icons/nearby-192.png", { method: "HEAD", cache: "no-store" }).then((r) => r.ok, () => false)) location.reload();
      busy = false;
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("online", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("online", back);
    };
  }, []);
  const tel = phone ? phone.replace(/[^\d+]/g, "") : "";
  const share = () => {
    const url = `${location.origin}/nearby/shop/${slug}`;
    shareOut({ title: `${name} · Nearby Deals`, text: shareShopText(t, { name, area }, best, url), url, copied: t.toastCopied });
  };
  if (look)
    return (
      <div className="lk-bottom-acts" data-testid="shop-actions">
        <div>
          <DirectionsButton shop={shop} best={best} walkOn={walkOn} again className="lk-btn lk-go lk-big" testid="shop-go"><LkIcon name="go" />{plain(t.directions)}</DirectionsButton>
          {tel ? <a href={`tel:${tel}`} onClick={() => tap(slug, "call")} className="lk-btn lk-big"><LkIcon name="phone" />{plain(t.call)}</a> : <span className="lk-btn lk-big" aria-disabled="true">{plain(t.noPhone)}</span>}
          <button type="button" onClick={share} aria-label={t.shareShopAria} className="lk-btn lk-big !px-4"><LkIcon name="share" /></button>
        </div>
      </div>
    );
  return (
    <div className="space-y-2.5">
      <p className="flex items-center gap-2.5 rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-100 to-yellow-50 px-4 py-3 text-[15px] leading-snug font-extrabold text-amber-950 shadow-sm">
        <span className="text-2xl" aria-hidden="true">🎁</span>
        <span>
          {t.shopWant} <span className="whitespace-nowrap rounded-md bg-emerald-700 px-1.5 py-0.5 text-white">{t.directions}</span> {t.shopWant2}
        </span>
        <span className="ml-auto text-xl font-black text-emerald-700 motion-safe:animate-bounce" aria-hidden="true">⬇</span>
      </p>
    <div className="grid grid-cols-[1fr_1fr_auto] gap-2.5">
      <DirectionsButton shop={shop} best={best} walkOn={walkOn} again className="rounded-2xl bg-emerald-700 py-3.5 text-center text-base font-bold text-white shadow-sm ring-4 ring-amber-300/70 active:scale-[0.98]" testid="shop-go">
        {t.directions}
      </DirectionsButton>
      {tel ? (
        <a href={`tel:${tel}`} onClick={() => tap(slug, "call")} className="rounded-2xl bg-emerald-700 py-3.5 text-center text-base font-bold text-white shadow-sm active:scale-[0.98]">
          {t.call}
        </a>
      ) : (
        <span className="rounded-2xl bg-stone-200 py-3.5 text-center text-base font-bold text-stone-500">{t.noPhone}</span>
      )}
      <button type="button" onClick={share} aria-label={t.shareShopAria} className="grid w-14 place-items-center rounded-2xl bg-white text-xl shadow-sm ring-1 ring-stone-200 active:scale-95">
        📤
      </button>
    </div>
    </div>
  );
}
