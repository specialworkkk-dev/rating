"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const AWAY_MS = 5 * 60_000;

// The boxes this person has typed in or chosen something with. (What a box holds is not enough: many are filled in by the page itself.)
const touched = new Set();
if (typeof document !== "undefined") document.addEventListener("input", (e) => e.target?.matches?.('input:not([type="checkbox"], [type="radio"]), textarea') && touched.add(e.target), true);

/** Something half done on this screen: a window open, words typed, a photo chosen. A page drawn anew could lose it. */
export const halfDone = () => {
  for (const e of touched) if (!e.isConnected) touched.delete(e);
  return Boolean(document.querySelector('[role="dialog"], dialog[open], img[src^="blob:"]')) || [...touched].some((e) => e.value !== "");
};

/**
 * An installed app can stay open for days. Coming back to it after 5 minutes or more fetches the page again, so it shows what the admin has
 * switched on or changed since (and, after a release, the new version) instead of the screen from before.
 */
export function useBackRefresh() {
  const router = useRouter();
  useEffect(() => {
    let left = document.visibilityState === "visible" ? 0 : Date.now();
    const turn = () => {
      if (document.visibilityState !== "visible") return void (left = Date.now());
      const away = left ? Date.now() - left : 0;
      left = 0;
      if (away >= AWAY_MS && navigator.onLine !== false && !halfDone()) router.refresh();
    };
    document.addEventListener("visibilitychange", turn);
    return () => document.removeEventListener("visibilitychange", turn);
  }, [router]);
}
