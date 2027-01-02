"use client";

import { useEffect, useState } from "react";
import { installState } from "@/components/useNearbyInstall";
import { mayBar } from "@/lib/nearbyInstall";

/**
 * The small "get the app" bar at the bottom of the screen, on every visit of a phone that doesn't have the app. It never stands in the way: it
 * hides while something is typed or a window is open (app/globals.css, .inst-bar), and ✕ puts it away until the next visit.
 * `hidden`: the big card is open. `onSeen`: it came on the screen.
 */
export default function InstallBar({ kind, hidden = false, icon, title, sub, cta, close, tone, onInstall, onSeen }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const check = () => document.visibilityState === "visible" && setShow(mayBar(kind, installState.load()));
    const timer = setTimeout(check, 1200); // the page itself comes first
    document.addEventListener("visibilitychange", check); // an app left open and come back to is a new visit
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [kind]);
  const on = show && !hidden && mayBar(kind, installState.load());
  useEffect(() => {
    if (on) onSeen?.();
  }, [on]);
  if (!on) return null;
  return (
    <aside className="inst-bar" aria-label={title} data-testid="install-bar">
      <div className="mx-auto flex max-w-xl items-center gap-2.5 rounded-2xl bg-white py-2 pr-1 pl-2.5 shadow-[0_6px_24px_rgba(0,0,0,0.22)] ring-1 ring-black/10">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={icon} alt="" className="size-10 shrink-0 rounded-xl max-[359px]:hidden" />
        <p className="min-w-0 flex-1 text-sm leading-tight text-stone-900">
          <b className="line-clamp-3">{title}</b>
          <span className="line-clamp-2 text-xs text-stone-600">{sub}</span>
        </p>
        <button type="button" onClick={onInstall} className={`inst-go min-h-11 max-w-[8.5rem] max-[359px]:max-w-[6.75rem] shrink-0 rounded-xl px-3 text-sm leading-tight font-extrabold text-white active:scale-95 ${tone}`}>{cta}</button>
        <button type="button" aria-label={close} onClick={() => { installState.save(installState.closeBar(installState.load())); setShow(false); }} className="grid size-11 shrink-0 place-items-center text-lg text-stone-500">✕</button>
      </div>
    </aside>
  );
}
