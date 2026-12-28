"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import TabPending from "./TabPending";

/**
 * Header navigation. `variant="bar"` is the inline version (tablet/desktop);
 * `variant="tabs"` is the full-width second row on phones.
 * Each link: { href, label, short?, exact?, badge?, activeFor? }; `short` is used in the phone tabs. `activeFor` lists the
 * paths (and their sub-pages) where the link counts as the current one.
 */
export default function NavLinks({ links, variant = "bar" }) {
  const pathname = usePathname();
  if (!links.length) return null;
  const tabs = variant === "tabs";
  const bottom = variant === "bottom"; // the owner's phone bar: always under the thumb, like the apps they already use

  return (
    <nav
      className={bottom ? "fixed inset-x-0 bottom-0 z-40 border-t border-stone-200 bg-white shadow-[0_-4px_16px_rgba(28,25,23,0.06)] sm:hidden" : tabs ? "flex" : "flex items-center gap-1 text-sm"}
      style={bottom ? { paddingBottom: "env(safe-area-inset-bottom)" } : undefined}
      aria-label="Sections"
    >
      <div className={bottom ? "mx-auto flex max-w-2xl" : "contents"}>
      {links.map((l) => {
        const under = (p) => pathname === p || pathname.startsWith(`${p}/`);
        const active = (l.exact ? pathname === l.href : under(l.href)) || Boolean(l.activeFor?.some(under));
        return (
          <Link
            key={l.href}
            href={l.href}
            // Load the other tab in the background, so the first tap is instant.
            prefetch={true}
            aria-current={active ? "page" : undefined}
            className={
              bottom
                ? `relative flex flex-1 flex-col items-center justify-center gap-0.5 px-1 pt-2 pb-2 text-[12px] leading-tight font-semibold ${active ? "text-ink" : "text-stone-500"}`
                : tabs
                ? `relative flex flex-1 items-center justify-center gap-1.5 border-b-2 py-2.5 text-sm font-medium ${
                    active ? "border-stone-900 text-ink" : "border-transparent text-stone-500"
                  }`
                : `relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium whitespace-nowrap transition-colors ${
                    active ? "bg-stone-100 text-ink" : "text-stone-500 hover:bg-stone-50 hover:text-ink"
                  }`
            }
          >
            {bottom ? (
              <>
                {active && <span className="absolute top-0 h-0.5 w-8 rounded-full bg-stone-900" aria-hidden="true" />}
                <span className="relative text-[22px] leading-none" aria-hidden="true">
                  {l.icon}
                  {l.badge > 0 && (
                    <span className="absolute -top-1.5 -right-3 rounded-full bg-red-600 px-1.5 text-[10px] leading-4 font-bold text-white tabular-nums">{l.badge > 99 ? "99+" : l.badge}</span>
                  )}
                </span>
                <span className="max-w-full truncate">{l.short || l.label}</span>
                {l.badge > 0 && <span className="sr-only"> ({l.badge})</span>}
              </>
            ) : tabs ? (
              <span className="flex flex-col items-center gap-0.5 leading-tight">
                {l.icon && (
                  <span className="text-lg" aria-hidden="true">
                    {l.icon}
                  </span>
                )}
                <span className="text-[13px]">{l.short || l.label}</span>
              </span>
            ) : (
              <>
                {l.icon && <span aria-hidden="true">{l.icon}</span>}
                {l.label}
              </>
            )}
            {!bottom && l.badge > 0 && (
              <span className="rounded-full bg-red-600 px-1.5 text-[11px] leading-4.5 font-bold text-white tabular-nums">
                {l.badge > 99 ? "99+" : l.badge}
              </span>
            )}
            <TabPending />
          </Link>
        );
      })}
      </div>
    </nav>
  );
}
