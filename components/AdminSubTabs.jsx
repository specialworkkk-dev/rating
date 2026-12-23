"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** A row of tabs under the top menu, for the pages that belong together (Deals / Billing / Share app, Token / Coin page). */
export default function AdminSubTabs({ tabs }) {
  const pathname = usePathname();
  if (tabs.length < 2) return null; // one page only: nothing to switch between
  return (
    <nav aria-label="Section pages" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
      <ul className="flex w-max min-w-full gap-1 rounded-2xl bg-stone-200/60 p-1 text-sm">
        {tabs.map((t) => {
          const on = pathname === t.href;
          return (
            <li key={t.href} className="flex-1">
              <Link href={t.href} aria-current={on ? "page" : undefined} className={`flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 font-medium whitespace-nowrap ${on ? "bg-white text-ink shadow-sm" : "text-stone-600 hover:text-ink"}`}>
                <span aria-hidden="true">{t.icon}</span>
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
