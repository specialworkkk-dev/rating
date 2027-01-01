"use client";

import { useNb } from "@/components/NbLang";
import { pl } from "@/lib/nearbyLang";

/**
 * Under the filters while "Open now" is on: how many closed shops are left out (never in silence), and that shops which gave no opening hours are
 * still in the list. `onShow`: brings the closed ones back (null where a bigger button for it is on the screen already).
 */
export default function OpenNote({ hidden, unknown, onShow }) {
  const { t, look } = useNb();
  if (!hidden && !unknown) return null;
  return (
    <div className={`flex flex-wrap items-center gap-x-3 ${look ? "lk-small" : "text-sm text-stone-600"}`} data-testid="open-note">
      <p role="status">
        {hidden > 0 && <b data-testid="open-hidden">{pl(t, "openHidden", hidden)} </b>}
        {unknown && <span data-testid="open-unknown">{t.openUnknown}</span>}
      </p>
      {hidden > 0 && onShow && (
        <button type="button" onClick={onShow} className={look ? "lk-text !px-0 text-[var(--lk-green)]" : "nb-hit font-bold text-emerald-800 underline"} data-testid="open-off">{t.openOff}</button>
      )}
    </div>
  );
}
