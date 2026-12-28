"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import TabPending from "./TabPending";

/**
 * The tabs under the top menu, for the pages that belong together.
 * A few pages (Token / Coin page): one row.
 * Many pages (Deals): short group chips on top (Shops / Money / Customers) and only that group's pages underneath,
 * so nothing is cut off on a laptop and every page is two taps away. A person who may open only one group sees just its row.
 */
export default function AdminSubTabs({ tabs }) {
  const pathname = usePathname();
  const activeRef = useRef(null);
  useEffect(() => {
    // On a phone the row scrolls: bring the open page into view.
    activeRef.current?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, [pathname]);
  if (tabs.length < 2) return null; // one page only: nothing to switch between

  const groups = [];
  for (const t of tabs) {
    if (!t.group) continue;
    let g = groups.find((x) => x.name === t.group);
    if (!g) groups.push((g = { name: t.group, icon: t.groupIcon, tabs: [] }));
    g.tabs.push(t);
  }
  const grouped = groups.length > 1 && groups.length === new Set(tabs.map((t) => t.group)).size && tabs.every((t) => t.group);
  const current = grouped ? groups.find((g) => g.tabs.some((t) => t.href === pathname)) || groups[0] : null;
  const row = grouped ? current.tabs : tabs;

  return (
    <div className="space-y-2">
      {grouped && (
        <nav aria-label="Page groups">
          <ul className="flex flex-wrap gap-2 text-sm">
            {groups.map((g) => {
              const on = g === current;
              return (
                <li key={g.name}>
                  <Link href={g.tabs[0].href} aria-current={on ? "true" : undefined} className={`nb-hit flex items-center gap-1.5 rounded-full px-4 py-1.5 font-semibold ${on ? "bg-ink text-white" : "bg-stone-200/70 text-stone-700 hover:text-ink"}`}>
                    <span aria-hidden="true">{g.icon}</span>
                    {g.name}
                    <TabPending />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
      <nav aria-label="Section pages" className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
        <ul className="flex w-max min-w-full gap-1 max-sm:w-full max-sm:flex-wrap rounded-2xl bg-stone-200/60 p-1 text-sm">
          {row.map((t) => {
            const on = pathname === t.href;
            return (
              <li key={t.href} className="flex-1 max-sm:basis-[45%]">
                <Link ref={on ? activeRef : null} href={t.href} aria-current={on ? "page" : undefined} className={`relative flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 font-medium whitespace-nowrap ${on ? "bg-white text-ink shadow-sm" : "text-stone-600 hover:text-ink"}`}>
                  <span aria-hidden="true">{t.icon}</span>
                  {t.label}
                  <TabPending />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
