"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useNb } from "@/components/NbLang";
import { fmtClock, istClock } from "@/lib/dealsHours";
import { fillNb } from "@/lib/nearbyLang";
import { endsIn } from "@/lib/nearbyUi";
import { hereToday, soldToday } from "@/lib/todayCore";

// What a lari owner said about today (the admin's switches "I am here today" and "Sold out today"). Everything here draws nothing when nothing was said.

const onReturn = (again) => {
  document.addEventListener("visibilitychange", again);
  return () => document.removeEventListener("visibilitychange", again);
};
/** Is this product sold out today? A page can be opened from a copy made yesterday: it is first drawn as it was made, then put right by the phone's own clock. */
export const useSoldToday = (d) => useSyncExternalStore(onReturn, () => soldToday(d), () => Boolean(d?.soldOn));

const two = (n) => String(n).padStart(2, "0");
const TONE = { light: "text-emerald-700", dark: "text-emerald-200" };

/** "Location updated today, 9:10 AM". Like the opening hours it is judged on the phone's clock once the page is shown: the page may have been kept since yesterday. */
export function HereLine({ at, className = "", tone = "light" }) {
  const { t, lang } = useNb();
  const [now, setNow] = useState(null);
  useEffect(() => {
    if (!at) return;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, [at]);
  if (!now || !hereToday(at, now)) return null;
  const m = istClock(new Date(at)).t;
  return <span className={`nb-fade block text-xs font-bold ${TONE[tone]} ${className}`} data-testid="here-today">{fillNb(t.hereAt, { t: fmtClock(`${two(Math.floor(m / 60))}:${two(m % 60)}`, lang) })}</span>;
}

/** "Sold out today" on a product that has no other label about its days. */
export function SoldTag({ d, className = "" }) {
  const { t } = useNb();
  return useSoldToday(d) ? <span className={`rounded-md bg-stone-900 px-1.5 py-0.5 text-xs font-extrabold text-white ${className}`} data-testid="sold-today">{t.soldOut}</span> : null;
}

/** In the opened product: sold out today, and that it is back tomorrow (unless today is its last day). */
export function SoldNote({ d, className = "" }) {
  const { t } = useNb();
  if (!useSoldToday(d)) return null;
  return <p role="status" className={className} data-testid="sold-note"><b>{t.soldOut}.</b>{endsIn(d.endsAt).days >= 1 ? ` ${t.soldBack}` : ""}</p>;
}
