"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/** Owner dashboard: "🪔 Diwali is in 5 days. Send your customers an offer?" (hide per festival). */
export default function FestivalReminder({ festival, offersOn, dismissed = false }) {
  const key = `rb_fest_${festival.date}`;
  // The page already knows (from a cookie) whether this was dismissed, so the banner is drawn, or not, from the first paint.
  const [hidden, setHidden] = useState(dismissed);

  // Dismissed before this cookie existed (saved in the phone's storage): hide it once and move the mark to the cookie.
  useEffect(() => {
    try {
      if (localStorage.getItem(key)) {
        document.cookie = `${key}=1; max-age=${60 * 60 * 24 * 60}; path=/app; samesite=lax`;
        setHidden(true);
      }
    } catch {}
  }, [key]);

  if (hidden) return null;
  const when = festival.days === 0 ? "is today" : festival.days === 1 ? "is tomorrow" : `is in ${festival.days} days`;
  return (
    <section className="rounded-2xl bg-gradient-to-r from-amber-50 to-orange-50 p-4 ring-1 ring-amber-200 sm:flex sm:items-center sm:gap-4">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white/70 text-3xl ring-1 ring-amber-100" aria-hidden="true">
          {festival.emoji}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-base leading-snug font-bold">
            {festival.name} {when}!
          </p>
          <p className="mt-0.5 text-sm leading-snug text-stone-600">
            {offersOn ? "Send your followers a festive offer to bring them in." : "Shops with Offers send festive offers straight to customers’ phones."}
          </p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 sm:mt-0 sm:shrink-0">
        <Link
          href={offersOn ? `/app/dashboard/offers?template=${festival.template}` : "/app/dashboard/offers"}
          className="flex-1 rounded-xl bg-ink px-4 py-2.5 text-center text-sm font-semibold text-white sm:flex-none"
        >
          {offersOn ? "Create offer" : "See Offers ⭐"}
        </Link>
        <button
          type="button"
          onClick={() => {
            document.cookie = `${key}=1; max-age=${60 * 60 * 24 * 60}; path=/app; samesite=lax`;
            setHidden(true);
          }}
          className="rounded-xl px-4 py-2.5 text-sm font-medium text-stone-600 ring-1 ring-amber-200 hover:bg-white/70"
        >
          Not now
        </button>
      </div>
    </section>
  );
}
