import { PAGE_SIZES } from "@/lib/dealsCore";

/** "Show 3 · 5 · 10": how many products are on one page. */
export function PageSizes({ w, size, onSize }) {
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={w.dlPgShow} data-testid="page-sizes">
      <span className="text-sm text-muted">{w.dlPgShow}</span>
      {PAGE_SIZES.map((n) => (
        <button key={n} type="button" onClick={() => onSize(n)} aria-pressed={n === size} className={`h-10 min-w-10 rounded-xl border px-2 text-sm font-bold tabular-nums ${n === size ? "border-ink bg-ink text-white" : "border-stone-300 bg-white"}`}>
          {n}
        </button>
      ))}
    </div>
  );
}

/** ‹ Previous · Page 2 of 6 · Next ›. Nothing when everything fits on one page. */
export default function DealsPager({ w, page, pages, onPage, label }) {
  if (pages < 2) return null;
  const btn = "h-11 rounded-xl border border-stone-300 bg-white px-4 text-sm font-bold disabled:opacity-40";
  return (
    <nav className="flex items-center justify-between gap-2" aria-label={label} data-testid="pager">
      <button type="button" onClick={() => onPage(page - 1)} disabled={page <= 1} className={btn} data-testid="page-prev">
        ‹ {w.dlPgPrev}
      </button>
      <span className="text-center text-sm font-semibold tabular-nums" aria-live="polite">
        {w.dlPgOf.replace("{n}", page).replace("{m}", pages)}
      </span>
      <button type="button" onClick={() => onPage(page + 1)} disabled={page >= pages} className={btn} data-testid="page-next">
        {w.dlPgNext} ›
      </button>
    </nav>
  );
}
