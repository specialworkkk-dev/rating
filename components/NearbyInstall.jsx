"use client";

import { useEffect, useRef, useState } from "react";
import { copyText } from "@/lib/bannerCaption";
import { mayNudge, nudgeDelayMs, offers } from "@/lib/nearbyInstall";
import LogoFix from "@/components/LogoFix";
import InstallBar from "@/components/InstallBar";
import { note } from "@/components/nearbyTaste";
import { installState, useNearbyInstall } from "@/components/useNearbyInstall";
import LkIcon from "@/components/look/LkIcon";
import { useNb } from "@/components/NbLang";
import { useBackLayers } from "@/components/useBackLayers";

const OPEN = "nb-install-open";

function ShareGlyph({ label }) {
  return (
    <svg viewBox="0 0 24 24" className="inline size-5 -translate-y-px align-middle text-emerald-700" aria-label={label} role="img">
      <path d="M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The small "Install app" button in the top bar: works at any time, never snoozed. Hidden once the app is installed. */
export function InstallChip() {
  const { t, look } = useNb();
  const { kind, install } = useNearbyInstall();
  if (!kind || kind === "installed" || kind === "none") return null;
  const press = () => (kind === "prompt" ? install() : window.dispatchEvent(new Event(OPEN)));
  if (look) return <button type="button" onClick={press} aria-label={t.installBtn.replace(/^⬇\s*/, "")} className="lk-inst"><LkIcon name="install" /><span aria-hidden="true">{t.installBtn.replace(/^⬇\s*/, "")}</span></button>;
  return (
    <button
      type="button"
      onClick={press}
      className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-amber-300 to-amber-400 px-3.5 py-1.5 text-sm font-extrabold text-emerald-950 shadow-md ring-1 ring-amber-200 active:scale-95"
    >
      <span aria-hidden="true">⬇</span> {t.installBtn.replace(/^⬇\s*/, "")}
    </button>
  );
}

const PERKS = [
  ["⚡", "perk1", "perk1s"],
  ["❤️", "perk2", "perk2s"],
  ["📍", "perk3", "perk3s"],
];

/**
 * Gets customers to install the app. On every visit the phone is looked at again: with the app on it nothing is ever shown; without it the small
 * bar (InstallBar) is there, and the big card pops up at a good moment (after saving a product, on a second visit, or after a short time).
 * "Not now" keeps the card away a day, then 3, then a week each time.
 */
export default function NearbyInstall() {
  const { t } = useNb();
  const { kind, install, have, standalone, openInChrome } = useNearbyInstall();
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(null);
  const [copied, setCopied] = useState(false);
  const [thanks, setThanks] = useState(false);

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

  // For the admin's totals (Admin → Deals → Customer behaviour): opened from the installed app.
  useEffect(() => {
    if (!standalone) return;
    const timer = setTimeout(() => note("app_open"), 1500);
    return () => clearTimeout(timer);
  }, [standalone]);

  // The moments to ask.
  useEffect(() => {
    if (!state || !offers(kind)) return;
    let timer;
    const ask = () => {
      clearTimeout(timer);
      if (!mayNudge(kind, installState.load())) return;
      // Not over their typing, over something they have open, or on a phone that was put away: a moment later.
      if (document.visibilityState !== "visible" || document.activeElement?.matches?.("input, textarea, select") || document.querySelector('[role="dialog"]')) {
        timer = setTimeout(ask, 8000);
        return;
      }
      note("inst_ask");
      setOpen(true);
    };
    const soon = (ms) => {
      clearTimeout(timer);
      timer = setTimeout(ask, ms);
    };
    const back = () => document.visibilityState === "visible" && soon(4000); // an app left open and come back to is a new visit
    soon(nudgeDelayMs(state));
    window.addEventListener("nb-engaged", ask);
    document.addEventListener("visibilitychange", back);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("nb-engaged", ask);
      document.removeEventListener("visibilitychange", back);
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
      note("inst_done");
      setOpen(false);
      setThanks(true);
      setTimeout(() => setThanks(false), 6000);
    };
    window.addEventListener("appinstalled", done);
    return () => window.removeEventListener("appinstalled", done);
  }, []);

  // The phone's Back button (and Escape) put the card away, not whatever is behind it.
  const card = open && offers(kind);
  const box = useRef(null);
  useBackLayers(card ? 1 : 0, () => notNow());
  useEffect(() => {
    if (!card) return;
    box.current?.focus();
    const key = (e) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      notNow();
    };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, [card]);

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
      <div role="status" className="fixed inset-x-4 bottom-20 z-[70] mx-auto max-w-sm rounded-2xl bg-emerald-700 px-4 py-3 text-center text-sm font-bold text-white shadow-xl">
        {t.installedOk}
      </div>
    );
  }
  if (standalone) return <LogoFix path="/nearby" tone="bg-emerald-700" t={{ ask: t.lgAsk, yes: t.lgYes, no: t.lgNo, title: t.lgTitle, steps: [t.lgS1, t.lgS2, t.lgS3], copy: t.lgCopy, copied: t.lgCopied, got: t.lgGot }} />;
  if (!offers(kind)) return null;
  if (!open)
    return (
      <InstallBar
        kind={kind}
        icon="/icons/nearby-192.png?v=4"
        title={t.instTitle}
        sub={t.instBarSub}
        cta={t.installBtn.replace(/^⬇\s*/, "")}
        close={t.notNow}
        tone="bg-emerald-700"
        onInstall={() => (kind === "prompt" ? accept() : setOpen(true))}
        onSeen={() => note("inst_ask")}
      />
    );

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40" role="dialog" aria-modal="true" aria-label={t.instTitle} onClick={(e) => e.target === e.currentTarget && notNow()}>
      <div ref={box} tabIndex={-1} className="w-full max-w-xl rounded-t-3xl bg-white px-5 pt-5 shadow-2xl outline-none" style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}>
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/nearby-192.png?v=4" alt="" className="size-14 shrink-0 rounded-2xl shadow ring-1 ring-black/5" />
          <div className="min-w-0">
            <h2 className="text-xl leading-tight font-extrabold">{t.instTitle}</h2>
            <p className="text-sm text-stone-600">{t.instSub}</p>
          </div>
        </div>

        <ul className="mt-4 space-y-2.5">
          {PERKS.map(([icon, head, sub]) => (
            <li key={head} className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-emerald-50 text-lg" aria-hidden="true">{icon}</span>
              <p className="text-sm">
                <b>{t[head]}</b> <span className="text-stone-600">· {t[sub]}</span>
              </p>
            </li>
          ))}
        </ul>

        {kind === "ios" && (
          <ol className="mt-4 space-y-2 rounded-2xl bg-emerald-50 p-4 text-sm">
            <li>1. {t.iosTap} <ShareGlyph label={t.iosShare} /> <b>{t.iosShare}</b> {t.iosTap2}</li>
            <li>2. {t.ios2}</li>
            <li>3. {t.ios3}</li>
          </ol>
        )}
        {kind === "menu" && (
          <ol className="mt-4 space-y-2 rounded-2xl bg-emerald-50 p-4 text-sm">
            <li>1. {t.menu1}</li>
            <li>2. {t.menu2}</li>
            <li>3. {t.menu3}</li>
          </ol>
        )}
        {kind === "inapp" && (
          <div className="mt-4 space-y-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950">
            <p>{t.inapp1}</p>
            {/Android/i.test(typeof navigator === "undefined" ? "" : navigator.userAgent) ? (
              <button type="button" onClick={openInChrome} className="w-full rounded-xl bg-amber-500 py-2.5 font-bold text-amber-950 active:scale-[0.98]">{t.openChrome}</button>
            ) : (
              <p>{t.inapp2}</p>
            )}
            <button
              type="button"
              onClick={async () => {
                setCopied(await copyText(`${location.origin}/nearby`));
                setTimeout(() => setCopied(false), 2500);
              }}
              className="w-full rounded-xl bg-white py-2.5 font-semibold ring-1 ring-amber-300"
            >
              {copied ? t.linkCopied : t.copyLink}
            </button>
          </div>
        )}

        <div className="mt-5 flex gap-3">
          {kind === "prompt" ? (
            <button type="button" onClick={accept} className="flex-1 rounded-2xl bg-emerald-700 py-3.5 text-base font-extrabold text-white shadow active:scale-[0.98]">{t.installBtn}</button>
          ) : (
            <button type="button" onClick={notNow} className="flex-1 rounded-2xl bg-emerald-700 py-3.5 text-base font-extrabold text-white shadow active:scale-[0.98]">{t.gotIt}</button>
          )}
          <button type="button" onClick={notNow} className="rounded-2xl px-4 py-3.5 text-base font-semibold text-stone-500 active:bg-stone-100">{t.notNow}</button>
        </div>
        {kind !== "prompt" && <button type="button" onClick={() => { have(); setOpen(false); }} className="mt-1 min-h-11 w-full text-sm font-semibold text-stone-600 underline">{t.instHave}</button>}
      </div>
    </div>
  );
}
