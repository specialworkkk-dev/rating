"use client";

import { useEffect, useRef, useState } from "react";
import RenewButtons from "@/components/RenewButtons";
import { useBackLayers } from "@/components/useBackLayers";
import { dueLine } from "@/lib/feeMessage";
import { istDayKey } from "@/lib/planEnding";
import { tr } from "@/lib/ownerLang";

const KEY = "rb_plan_pop";
const LOCALE = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" };

/** "opened *42 times*" with the starred part in bold. */
const Bold = ({ text }) => text.split("*").map((part, i) => (i % 2 ? <b key={i} className="font-extrabold text-ink">{part}</b> : part));

/**
 * "Your plan ends soon" for owners and lari wala: a card that pops up when the end is close, with Call and WhatsApp
 * buttons for the admin's phone. ✕ or "Remind me tomorrow" hides it for the rest of the day; it comes back tomorrow
 * until the plan is renewed. For a lari wala on a fixed monthly price it says the payment is due instead (`ending.kind` "payment"), with `results`: what
 * customers did with the shop (may be blank). `shopKey` keeps one phone with several shops apart.
 */
export default function PlanEndingPopup({ ending, phone, shopName, shopKey, lang = "en", deals = false, results = "" }) {
  const t = tr(lang);
  const [open, setOpen] = useState(false);
  const card = useRef(null);
  useBackLayers(open && ending ? 1 : 0, () => close()); // the phone's Back button closes the card, not the page

  useEffect(() => {
    let seen = null;
    try {
      seen = JSON.parse(localStorage.getItem(KEY) || "null");
    } catch {}
    if (seen && seen.day === istDayKey() && seen.shop === shopKey) return;
    const timer = setTimeout(() => setOpen(true), 700); // let the page appear first
    return () => clearTimeout(timer);
  }, [shopKey]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    card.current?.focus();
    const onKey = (e) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  function close() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ day: istDayKey(), shop: shopKey }));
    } catch {}
    setOpen(false);
  }

  if (!open || !ending) return null;
  const what = ending.kind === "trial" ? t.peWhatTrial : t.peWhatPlan;
  const pay = ending.kind === "payment";
  const [today, tomorrow, inDays] = pay ? [t.pePayToday, t.pePayTomorrow, t.pePayInDays] : [t.peToday, t.peTomorrow, t.peInDays];
  const title = (ending.daysLeft === 0 ? today : ending.daysLeft === 1 ? tomorrow : inDays).replace("{what}", what).replace("{n}", String(ending.daysLeft));
  const date = new Intl.DateTimeFormat(LOCALE[lang] || "en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" }).format(new Date(`${ending.endsOn}T12:00:00+05:30`));
  const urgent = ending.daysLeft <= 2;

  return (
    <div data-plan-popup className="nb-fade fixed inset-0 z-[60] flex items-center justify-center bg-stone-900/70 p-4 backdrop-blur-[2px]" onClick={(e) => e.target === e.currentTarget && close()}>
      <div ref={card} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="nb-rise relative w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl outline-none">
        <button
          type="button"
          onClick={close}
          aria-label={t.peClose}
          className="absolute top-3 right-3 z-10 grid size-11 place-items-center rounded-full bg-black/25 text-2xl leading-none font-bold text-white backdrop-blur-sm active:scale-90"
        >
          ✕
        </button>
        <div className={`relative px-6 pt-8 pb-6 text-center text-white ${urgent ? "bg-gradient-to-br from-red-600 via-rose-600 to-orange-500" : "bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500"}`}>
          <span className="pointer-events-none absolute -top-10 -left-10 size-40 rounded-full bg-white/10" aria-hidden="true" />
          <span className="pointer-events-none absolute -right-12 -bottom-14 size-44 rounded-full bg-white/10" aria-hidden="true" />
          <div className="relative mx-auto grid size-20 place-items-center rounded-full bg-white/20 text-5xl ring-4 ring-white/30 motion-safe:animate-pulse" aria-hidden="true">
            ⏰
          </div>
          <h2 className="relative mt-4 text-2xl leading-tight font-black drop-shadow-sm">{title}</h2>
          <p className="relative mx-auto mt-2 inline-block rounded-full bg-white/20 px-4 py-1 text-sm font-bold">{(pay ? t.pePayDate : t.peLast).replace("{date}", date)}</p>
        </div>
        <div className="space-y-4 px-5 pt-5 pb-5">
          {pay ? (
            <div className="space-y-2 text-center text-[15px] leading-snug text-stone-700">
              {results && <p data-testid="pay-results"><Bold text={results} /></p>}
              <p data-testid="pay-due"><Bold text={dueLine(lang, { fee: ending.fee, due: ending.endsOn })} /></p>
            </div>
          ) : (
            <p className="text-center text-[15px] leading-snug text-stone-700">{deals ? t.peStopsDeals : t.peStops}</p>
          )}
          <RenewButtons phone={phone} shopName={shopName} t={pay ? { ...t, peCall: t.pePayCall, peWaText: t.pePayWaText, peNoPhone: t.pePayNoPhone } : t} />
          <button type="button" onClick={close} className="w-full rounded-xl py-2.5 text-sm font-semibold text-stone-500 active:bg-stone-100">
            {t.peLater}
          </button>
        </div>
      </div>
    </div>
  );
}
