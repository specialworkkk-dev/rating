"use client";

import { useEffect, useState } from "react";
import { useNb } from "@/components/NbLang";
import { fmtClock, fmtWeekday, hoursStatus } from "@/lib/dealsHours";
import { fillNb } from "@/lib/nearbyLang";

/**
 * "Open · closes 9 pm" / "Closing soon · 9 pm" / "Closed · opens 9 am". Judged on the customer's phone clock in India time, after the page
 * is shown (the page itself is built a little earlier and kept for a moment, so it can't know). Draws nothing for a shop without hours.
 */
export default function NearbyHours({ hours, className = "", tone = "light" }) {
  const { t, lang } = useNb();
  const [now, setNow] = useState(null);
  useEffect(() => {
    if (!hours) return;
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, [hours]);
  const st = hours && now ? hoursStatus(hours, now) : null;
  if (!st) return null;
  let word;
  let rest;
  let color;
  if (st.open) {
    word = st.soon ? t.hrSoon : t.hrOpen;
    rest = fillNb(t.hrClosesAt, { t: fmtClock(st.closes, lang) });
    color = st.soon ? "amber" : "green";
  } else {
    word = st.closedToday ? t.hrClosedToday : t.hrClosed;
    const when = fmtClock(st.opens, lang);
    rest = st.opensIn === 0 ? fillNb(t.hrOpensAt, { t: when }) : st.opensIn === 1 ? fillNb(t.hrOpensTomorrow, { t: when }) : fillNb(t.hrOpensDay, { d: fmtWeekday(st.opensDay, lang), t: when });
    color = "red";
  }
  const dark = tone === "dark";
  const dot = { green: "bg-emerald-500", amber: "bg-amber-500", red: "bg-red-500" }[color];
  const text = dark ? { green: "text-emerald-200", amber: "text-amber-200", red: "text-red-200" }[color] : { green: "text-emerald-700", amber: "text-amber-700", red: "text-red-700" }[color];
  return (
    <p className={`nb-fade flex items-center gap-1.5 text-xs font-bold ${text} ${className}`} aria-label={`${t.hrAria}: ${word} ${rest}`} data-testid="shop-hours" data-state={color}>
      <span className={`size-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
      <span aria-hidden="true">{word}<span className="font-medium"> · {rest}</span></span>
    </p>
  );
}
