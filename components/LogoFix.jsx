"use client";

import { useEffect, useState } from "react";
import { copyText } from "@/lib/bannerCaption";
import { mayBeShortcut } from "@/lib/nearbyInstall";
import { installState } from "@/components/useNearbyInstall";

const KEY = "app_logo"; // answered on this phone: never asked again

/**
 * Opened from an icon that Chrome made as a "shortcut" and not as an app: then Chrome's logo comes up first, before ours. Asks once whether that is so
 * (a browser can't tell for sure) and shows how to put the real app there. Nothing at all in a real app, on an iPhone, or in a browser.
 * `t`: { ask, yes, no, title, steps: [..], copy, copied, got }; `path`: the address to open in Chrome.
 */
export default function LogoFix({ t, path, tone }) {
  const [at, setAt] = useState(""); // "" | "ask" | "fix"
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let off = false;
    const timer = setTimeout(async () => {
      try {
        if (localStorage.getItem(`${KEY}:${path}`)) return;
        const apps = await navigator.getInstalledRelatedApps?.();
        const standalone = window.matchMedia("(display-mode: standalone)").matches;
        if (!off && mayBeShortcut({ ua: navigator.userAgent, brands: navigator.userAgentData?.brands, standalone, apps })) setAt("ask");
      } catch {}
    }, 2500); // the page itself comes first
    return () => {
      off = true;
      clearTimeout(timer);
    };
  }, [path]);
  if (!at) return null;
  const close = () => {
    try {
      localStorage.setItem(`${KEY}:${path}`, "1");
    } catch {}
    setAt("");
  };
  const fix = () => {
    installState.save({ ...installState.load(), done: false, until: 0, bar: 0 }); // so that Chrome offers the app again
    setAt("fix");
  };
  const main = `min-h-11 rounded-xl px-4 text-sm font-extrabold text-white active:scale-95 ${tone}`;
  const plain = "min-h-11 rounded-xl px-4 text-sm font-bold text-stone-700 active:bg-stone-100";
  return (
    <aside className="inst-bar" aria-label={at === "ask" ? t.ask : t.title} data-testid="logo-fix">
      <div className="mx-auto max-w-xl rounded-2xl bg-white p-3 text-sm text-stone-900 shadow-[0_6px_24px_rgba(0,0,0,0.22)] ring-1 ring-black/10">
        {at === "ask" ? (
          <>
            <p className="font-bold">{t.ask}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={fix} className={main}>{t.yes}</button>
              <button type="button" onClick={close} className={plain}>{t.no}</button>
            </div>
          </>
        ) : (
          <>
            <p className="font-bold">{t.title}</p>
            <ol className="mt-1.5 list-decimal space-y-1 pl-5">{t.steps.map((x) => <li key={x}>{x}</li>)}</ol>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" onClick={async () => { setCopied(await copyText(`${location.origin}${path}`)); setTimeout(() => setCopied(false), 2500); }} className={main}>{copied ? t.copied : t.copy}</button>
              <button type="button" onClick={close} className={plain}>{t.got}</button>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
