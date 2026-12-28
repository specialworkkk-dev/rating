"use client";

import { stripScheme } from "@/lib/urlInput";

/** A link box with a fixed "https://" in front. `value` is the part after it; pasting a full link is fine. */
export default function UrlInput({ value, onChange, placeholder, label }) {
  return (
    <div className="mt-1 flex overflow-hidden rounded-lg border border-stone-300 bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100">
      <span className="flex shrink-0 items-center bg-stone-100 px-3 text-sm text-muted" aria-hidden="true">https://</span>
      <input
        className="w-full min-w-0 flex-1 bg-white px-3 py-2 text-sm outline-none"
        value={value}
        onChange={(e) => onChange(stripScheme(e.target.value))}
        placeholder={placeholder}
        inputMode="url"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        aria-label={label ? `${label} (starts with https://)` : "Link, starts with https://"}
      />
    </div>
  );
}
