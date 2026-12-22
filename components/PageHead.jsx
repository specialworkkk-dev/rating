import Link from "next/link";

/**
 * The top of every owner page, the same everywhere: an optional "‹ Home" chip, the title (the same word as the tab that
 * leads here), a one-line hint, and one optional action on the right (Listen, a saved badge, a period switch…).
 */
export default function PageHead({ icon, title, sub, back = null, action = null }) {
  return (
    <header className="space-y-2">
      {back && (
        <Link href={back.href} className="inline-flex items-center rounded-full bg-stone-100 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-200">
          ‹ {back.label}
        </Link>
      )}
      <div className="flex items-start gap-3">
        <h1 className="min-w-0 flex-1 text-2xl leading-tight font-bold tracking-tight">
          {icon && (
            <span className="mr-2" aria-hidden="true">
              {icon}
            </span>
          )}
          {title}
        </h1>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      {sub && <p className="text-sm text-muted">{sub}</p>}
    </header>
  );
}
