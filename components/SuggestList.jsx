"use client";

const SIGN = { product: "🏷️", shop: "🏪", area: "📍" };

/** The list under the search box (see components/useSuggest.js). */
export default function SuggestList({ s, label, className = "" }) {
  if (!s.items.length) return null;
  return (
    <ul id={s.id} role="listbox" aria-label={label} className={`overflow-hidden rounded-2xl bg-white py-1 text-base text-ink shadow-lg shadow-black/20 ring-1 ring-stone-200 ${className}`} data-testid="suggest">
      {s.items.map((x, i) => (
        // (the mouse button going down must not take the cursor out of the box: the list would be gone before the tap counts)
        <li key={`${x.kind}${x.text}`} id={`${s.id}-${i}`} role="option" aria-selected={i === s.at} onMouseDown={(e) => e.preventDefault()} onClick={() => s.pick(x.text)} className={`flex min-h-11 cursor-pointer items-center gap-3 px-4 py-1.5 ${i === s.at ? "bg-stone-200" : "hover:bg-stone-100 active:bg-stone-200"}`}>
          <span aria-hidden="true" className="shrink-0 text-sm">{SIGN[x.kind]}</span>
          <span className="min-w-0 flex-1 truncate font-semibold">{x.text}</span>
        </li>
      ))}
    </ul>
  );
}
