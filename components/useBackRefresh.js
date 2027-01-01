"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const AWAY_MS = 5 * 60_000;

/** Something half done that a page drawn anew could lose: a window open, words typed, a photo chosen. */
const busy = () =>
  Boolean(document.querySelector('[role="dialog"], dialog[open], img[src^="blob:"], img[src^="data:image/jpeg"]')) ||
  [...document.querySelectorAll('input:not([type]), input[type="text"], input[type="number"], input[type="password"], input[type="email"], input[type="tel"], textarea')].some((e) => e.value !== "");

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
      if (away >= AWAY_MS && navigator.onLine !== false && !busy()) router.refresh();
    };
    document.addEventListener("visibilitychange", turn);
    return () => document.removeEventListener("visibilitychange", turn);
  }, [router]);
}
