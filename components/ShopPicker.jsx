"use client";

import { useId, useState } from "react";
import useShopSearch from "@/components/useShopSearch";
import { smallInputClass } from "@/components/ui";

/**
 * Choose one shop: a search box with the shops that fit under it. `onPick(shop)` gets the whole row (lib/shopSearch.js says what is in it).
 * Works with the arrow keys and Enter too; Enter never sends the form the box stands in.
 */
export default function ShopPicker({ screen, first, onPick, label, placeholder = "Search a shop by name or area", none = "No shop yet", testid }) {
  const { q, setQ, rows, total, loading, error, retry } = useShopSearch(screen, first);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1); // the row Enter would pick; -1: none (nothing was typed or pointed at yet)
  const id = useId();
  const empty = first.total === 0;

  const close = () => {
    setOpen(false);
    setAt(-1);
  };
  const pick = (s) => {
    onPick(s);
    setQ("");
    close();
  };
  const onKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (open && !loading && rows[at]) pick(rows[at]);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      if (rows.length) {
        // A closed list opens at its first row: that one is always in sight.
        const next = !open ? 0 : e.key === "ArrowDown" ? (at + 1) % rows.length : (Math.max(at, 0) + rows.length - 1) % rows.length;
        setAt(next);
        document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: "nearest" });
      }
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      close();
    }
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="block text-sm font-medium">{label}</label>
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && rows[at] ? `${id}-${at}` : undefined}
        autoComplete="off"
        value={q}
        maxLength={80}
        disabled={empty}
        placeholder={empty ? none : placeholder}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={close}
        onChange={(e) => {
          setQ(e.target.value);
          setAt(e.target.value.trim() ? 0 : -1);
          setOpen(true);
        }}
        onKeyDown={onKeyDown}
        className={`${smallInputClass} mt-1`}
        data-testid={testid}
      />
      {open && !empty && (
        // Pressing in the list must not take the cursor out of the box: the box would close the list before the tap counts.
        <div onMouseDown={(e) => e.preventDefault()} className="absolute inset-x-0 z-20 mt-1 overflow-hidden rounded-xl bg-white shadow-lg ring-1 ring-stone-300">
          <ul id={`${id}-list`} role="listbox" aria-label={label} className={`max-h-64 overflow-y-auto ${loading ? "opacity-60" : ""}`}>
            {rows.map((s, i) => (
              <li key={s.id} id={`${id}-${i}`} role="option" aria-selected={i === at} onClick={() => !loading && pick(s)} onMouseMove={() => i !== at && setAt(i)} className={`cursor-pointer px-3 py-2 text-sm ${i === at ? "bg-stone-100" : ""}`} data-testid="shop-option">
                <span className="font-medium">{s.name}</span>
                {s.area && <span className="text-muted"> · {s.area}</span>}
              </li>
            ))}
          </ul>
          {error ? (
            <p role="alert" className="px-3 py-2 text-sm text-red-800">{error} <button type="button" onClick={retry} className="font-semibold underline">Try again</button></p>
          ) : loading && rows.length === 0 ? (
            <p className="px-3 py-2 text-sm text-muted">Searching…</p>
          ) : rows.length === 0 ? (
            <p className="px-3 py-2 text-sm text-muted">No shops match.</p>
          ) : (
            total > rows.length && <p className="border-t border-stone-100 px-3 py-1.5 text-xs text-muted">Showing {rows.length} of {total.toLocaleString("en-IN")}. Type more to find a shop.</p>
          )}
        </div>
      )}
    </div>
  );
}
