"use client";

import { useEffect, useRef, useState } from "react";
import { copyText } from "@/lib/bannerCaption";
import { mayNudge, nudgeDelayMs } from "@/lib/nearbyInstall";
import { installState, useNearbyInstall } from "@/components/useNearbyInstall";

const OPEN = "nb-install-open";

function ShareGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="inline size-5 -translate-y-px align-middle text-emerald-700" aria-label="Share" role="img">
      <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The small "Install app" button in the top bar: works at any time, never snoozed. Hidden once the app is installed. */
export function InstallChip() {
  const { kind, install } = useNearbyInstall();
  if (!kind || kind === "installed" || kind === "none") return null;
  return (
    <button
      type="button"
      onClick={() => (kind === "prompt" ? install() : window.dispatchEvent(new Event(OPEN)))}
      className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-amber-300 to-amber-400 px-3.5 py-1.5 text-sm font-extrabold text-emerald-950 shadow-md ring-1 ring-amber-200 active:scale-95"
    >
      <span aria-hidden="true">⬇</span> Install app
    </button>
  );
}

const PERKS = [
  ["⚡", "Opens in one tap", "straight from your home screen"],
  ["❤️", "Your saved deals stay handy", "no searching for the link"],
  ["📍", "Full screen, faster", "like any shopping app"],
];

/**
 * The install card. It pops up by itself at a good moment (after saving a product, on a second visit, or after a
 * short time) and then leaves the customer alone: "Not now" hides it 3 days, then 14, then 60.
 */
export default function NearbyInstall() {
  const { kind, install, openInChrome } = useNearbyInstall();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(null);
  const [copied, setCopied] = useState(false);
  const [thanks, setThanks] = useState(false);
  const asked = useRef(false);

  // Count this visit once per browser session.
  useEffect(() => {
    let s = installState.load();
    try {
      if (!sessionStorage.getItem("nb_visit")) {
        sessionStorage.setItem("nb_visit", "1");
        s = installState.countVisit(s);
        installState.save(s);
      }
    } catch {}
    setState(s);
  }, []);

  // The moments to ask.
  useEffect(() => {
    if (!state || !kind) return;
    const ask = () => {
      const s = installState.load();
      if (asked.current || !mayNudge(kind, s)) return;
      asked.current = true;
      setOpen(true);
    };
    const timer = setTimeout(ask, nudgeDelayMs(state));
    window.addEventListener("nb-engaged", ask);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("nb-engaged", ask);
    };
  }, [state, kind]);

  // The header button asks on request.
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN, onOpen);
    return () => window.removeEventListener(OPEN, onOpen);
  }, []);

  // Installed: close the card and say thanks once.
  useEffect(() => {
    const done = () => {
      setOpen(false);
      setThanks(true);
      setTimeout(() => setThanks(false), 6000);
    };
    window.addEventListener("appinstalled", done);
    return () => window.removeEventListener("appinstalled", done);
  }, []);

  function notNow() {
    installState.save(installState.dismiss(installState.load()));
    setOpen(false);
  }

  async function accept() {
    const outcome = await install();
    if (outcome === "accepted") setOpen(false);
    else if (outcome === "dismissed") notNow();
  }

  if (thanks) {
    return (
      <div role="status" className="fixed inset-x-4 bottom-20 z-[70] mx-auto max-w-sm rounded-2xl bg-emerald-600 px-4 py-3 text-center text-sm font-bold text-white shadow-xl">
        🎉 Installed! Find “Nearby Deals” on your home screen.
      </div>
    );
  }
  if (!open || !kind || kind === "installed" || kind === "none") return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40" role="dialog" aria-modal="true" aria-label="Install Nearby Deals" onClick={(e) => e.target === e.currentTarget && notNow()}>
      <div className="w-full max-w-xl rounded-t-3xl bg-white px-5 pt-5 shadow-2xl" style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}>
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/nearby-192.png?v=3" alt="" className="size-14 shrink-0 rounded-2xl shadow ring-1 ring-black/5" />
          <div className="min-w-0">
            <h2 className="text-xl leading-tight font-extrabold">Get the Nearby Deals app</h2>
            <p className="text-sm text-stone-600">Free. No login. Takes 5 seconds.</p>
          </div>
        </div>

        <ul className="mt-4 space-y-2.5">
          {PERKS.map(([icon, head, sub]) => (
            <li key={head} className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-50 text-lg" aria-hidden="true">{icon}</span>
              <p className="text-sm">
                <b>{head}</b> <span className="text-stone-600">· {sub}</span>
              </p>
            </li>
          ))}
        </ul>

        {kind === "ios" && (
          <ol className="mt-4 space-y-2 rounded-2xl bg-emerald-50 p-4 text-sm">
            <li>1. Tap the <ShareGlyph /> <b>Share</b> button at the bottom (or top) of Safari.</li>
            <li>2. Scroll down and tap <b>“Add to Home Screen”</b> ➕</li>
            <li>3. Tap <b>Add</b>. Open it from your home screen.</li>
          </ol>
        )}
        {kind === "menu" && (
          <ol className="mt-4 space-y-2 rounded-2xl bg-emerald-50 p-4 text-sm">
            <li>1. Tap the <b>⋮</b> menu at the top right of your browser.</li>
            <li>2. Tap <b>“Install app”</b> or <b>“Add to Home screen”</b>.</li>
            <li>3. Tap <b>Install</b>.</li>
          </ol>
        )}
        {kind === "inapp" && (
          <div className="mt-4 space-y-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950">
            <p>You opened this link inside another app (WhatsApp, Instagram…). To install, open it in your phone’s browser first.</p>
            {/Android/i.test(typeof navigator === "undefined" ? "" : navigator.userAgent) ? (
              <button type="button" onClick={openInChrome} className="w-full rounded-xl bg-amber-500 py-2.5 font-bold text-amber-950 active:scale-[0.98]">Open in Chrome</button>
            ) : (
              <p>Tap <b>⋯</b> or the <b>compass</b> icon, then <b>“Open in Safari”</b>.</p>
            )}
            <button
              type="button"
              onClick={async () => {
                setCopied(await copyText(`${location.origin}/nearby`));
                setTimeout(() => setCopied(false), 2500);
              }}
              className="w-full rounded-xl bg-white py-2.5 font-semibold ring-1 ring-amber-300"
            >
              {copied ? "✓ Link copied" : "Copy the link"}
            </button>
          </div>
        )}

        <div className="mt-5 flex gap-3">
          {kind === "prompt" ? (
            <button type="button" onClick={accept} className="flex-1 rounded-2xl bg-emerald-700 py-3.5 text-base font-extrabold text-white shadow active:scale-[0.98]">⬇ Install app</button>
          ) : (
            <button type="button" onClick={() => setOpen(false)} className="flex-1 rounded-2xl bg-emerald-700 py-3.5 text-base font-extrabold text-white shadow active:scale-[0.98]">Got it</button>
          )}
          <button type="button" onClick={notNow} className="rounded-2xl px-4 py-3.5 text-base font-semibold text-stone-500 active:bg-stone-100">Not now</button>
        </div>
      </div>
    </div>
  );
}
