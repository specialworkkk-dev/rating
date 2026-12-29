"use client";

import { useEffect, useRef, useState } from "react";
import { useBackLayers } from "@/components/useBackLayers";
import { installState, useNearbyInstall } from "@/components/useNearbyInstall";
import { copyText } from "@/lib/bannerCaption";
import { mayNudge } from "@/lib/nearbyInstall";
import { tr } from "@/lib/ownerLang";

const OPEN = "dl-install-open";
const SAVED = "dl-product-saved"; // sent by the products screen after a product was saved
const STORE = "dl_inst";

/** A small "Install app" button for the top of the lari wala page: works at any time, hidden once installed. */
export function DealsInstallChip({ lang = "en" }) {
  const t = tr(lang);
  const { kind, install } = useNearbyInstall(STORE);
  if (!kind || kind === "installed" || kind === "none") return null;
  return (
    <button type="button" onClick={() => (kind === "prompt" ? install() : window.dispatchEvent(new Event(OPEN)))} className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-sky-700 px-3.5 py-2 text-sm font-bold text-white shadow-sm active:scale-95">
      <span aria-hidden="true">⬇</span> {t.diInstall}
    </button>
  );
}

function Steps({ items }) {
  return (
    <ol className="mt-4 space-y-2 rounded-2xl bg-sky-50 p-4 text-sm text-sky-950">
      {items.map((x, i) => (
        <li key={i} className="flex gap-2">
          <b className="shrink-0">{i + 1}.</b> <span>{x}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * Asks the shop owner (on the password-link page) to put the app on the phone: a card right after a product was saved,
 * with the right steps for their phone. "Not now" hides it 3 days, then 14, then 60, like in the customer app.
 */
export default function DealsInstall({ lang = "en" }) {
  const t = tr(lang);
  const { kind, install, openInChrome } = useNearbyInstall(STORE);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [thanks, setThanks] = useState(false);
  const asked = useRef(false);
  useBackLayers(open && Boolean(kind) && kind !== "installed" && kind !== "none" ? 1 : 0, () => notNow()); // the phone's Back button closes the card, not the page

  // The card used to cover the form a few seconds after the page opened (every new vendor was typing their first product then).
  // Now the page stays clear: it asks once, right after a product was saved (a good moment: the vendor has just seen it work).
  // The "Install app" button at the top is always there for anyone who wants it sooner.
  useEffect(() => {
    if (!kind) return;
    let timer;
    const ask = () => {
      if (asked.current || !mayNudge(kind, installState.load())) return;
      // The "plan ends soon" card matters more: wait until it is closed.
      if (document.querySelector("[data-plan-popup]")) {
        timer = setTimeout(ask, 3000);
        return;
      }
      asked.current = true;
      setOpen(true);
    };
    const onSaved = () => {
      clearTimeout(timer);
      timer = setTimeout(ask, 1500);
    };
    window.addEventListener(SAVED, onSaved);
    return () => {
      window.removeEventListener(SAVED, onSaved);
      clearTimeout(timer);
    };
  }, [kind]);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    const done = () => {
      setOpen(false);
      setThanks(true);
      setTimeout(() => setThanks(false), 6000);
    };
    window.addEventListener(OPEN, onOpen);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener(OPEN, onOpen);
      window.removeEventListener("appinstalled", done);
    };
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

  if (thanks) return <div role="status" className="fixed inset-x-4 bottom-6 z-[70] mx-auto max-w-sm rounded-2xl bg-sky-700 px-4 py-3 text-center text-sm font-bold text-white shadow-xl">{t.diThanks}</div>;
  if (!open || !kind || kind === "installed" || kind === "none") return null;

  return (
    <div className="nb-fade fixed inset-0 z-[70] flex items-end justify-center bg-black/40" role="dialog" aria-modal="true" aria-label={t.diTitle} onClick={(e) => e.target === e.currentTarget && notNow()}>
      <div className="w-full max-w-xl rounded-t-3xl bg-white px-5 pt-5 shadow-2xl" style={{ paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}>
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png?v=4" alt="" className="size-14 shrink-0 rounded-2xl shadow ring-1 ring-black/5" />
          <div className="min-w-0">
            <h2 className="text-xl leading-tight font-extrabold">{t.diTitle}</h2>
            <p className="text-sm text-stone-600">{t.diSub}</p>
          </div>
        </div>
        <ul className="mt-4 space-y-2.5">
          {[["⚡", t.diP1], ["🏷️", t.diP2], ["📲", t.diP3]].map(([icon, text]) => (
            <li key={text} className="flex items-center gap-3 text-sm font-semibold">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sky-50 text-lg" aria-hidden="true">{icon}</span>
              {text}
            </li>
          ))}
        </ul>
        {kind === "ios" && <Steps items={[t.diIos1, t.diIos2, t.diIos3]} />}
        {kind === "menu" && <Steps items={[t.diMenu1, t.diMenu2, t.diMenu3]} />}
        {kind === "inapp" && (
          <div className="mt-4 space-y-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-950">
            <p>{t.diInApp}</p>
            {/Android/i.test(typeof navigator === "undefined" ? "" : navigator.userAgent) ? (
              <button type="button" onClick={openInChrome} className="w-full rounded-xl bg-amber-500 py-2.5 font-bold text-amber-950 active:scale-[0.98]">{t.diChrome}</button>
            ) : (
              <p>{t.diIosOut}</p>
            )}
            <button type="button" onClick={async () => { setCopied(await copyText(location.href)); setTimeout(() => setCopied(false), 2500); }} className="w-full rounded-xl bg-white py-2.5 font-semibold ring-1 ring-amber-300">
              {copied ? "✓" : "🔗"}
            </button>
          </div>
        )}
        <div className="mt-5 flex gap-3">
          {kind === "prompt" ? (
            <button type="button" onClick={accept} className="flex-1 rounded-2xl bg-sky-700 py-3.5 text-base font-extrabold text-white shadow active:scale-[0.98]">⬇ {t.diInstall}</button>
          ) : (
            <button type="button" onClick={notNow} className="flex-1 rounded-2xl bg-sky-700 py-3.5 text-base font-extrabold text-white shadow active:scale-[0.98]">{t.diGot}</button>
          )}
          <button type="button" onClick={notNow} className="rounded-2xl px-4 py-3.5 text-base font-semibold text-stone-500 active:bg-stone-100">{t.diLater}</button>
        </div>
      </div>
    </div>
  );
}
