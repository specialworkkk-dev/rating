"use client";

import { useEffect, useState } from "react";
import { DAY_NAMES, fmtTime, istNow, openStatus } from "@/lib/shopPageCore";

// "Open now" is worked out in the visitor's browser, so the cached page is never out of date.
export function OpenNow({ hours }) {
  const [s, setS] = useState(null);
  useEffect(() => {
    setS(openStatus(hours));
    const t = setInterval(() => setS(openStatus(hours)), 60000);
    return () => clearInterval(t);
  }, [hours]);
  if (!s) return <span className="inline-block h-7 w-36" aria-hidden="true" />;
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${s.open ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" : "bg-stone-100 text-stone-600 ring-1 ring-stone-200"}`}>
      <span className={`size-2 rounded-full ${s.open ? "animate-pulse bg-emerald-500" : "bg-stone-400"}`} />
      {s.label}
    </span>
  );
}

export function HoursList({ hours }) {
  const [today, setToday] = useState(-1);
  useEffect(() => setToday(istNow().day), []);
  return (
    <ul className="divide-y divide-stone-100 text-sm">
      {hours.map((h, i) => (
        <li key={i} className={`flex justify-between py-2 ${i === today ? "font-semibold text-ink" : "text-stone-600"}`}>
          <span>{DAY_NAMES[i]}</span>
          <span>{h.closed ? "Closed" : `${fmtTime(h.open)} – ${fmtTime(h.close)}`}</span>
        </li>
      ))}
    </ul>
  );
}
