"use client";

import { useEffect, useState } from "react";

/**
 * The rating page is cached for up to an hour, so a trial or paid period that ends on its own would
 * still look live. The server tells us when it ends (`until`); at that moment this shows the
 * "not available" screen instead. (The rating API refuses the rating either way.)
 */
export default function ExpiryGuard({ until, fallback, children }) {
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    const end = until ? new Date(until).getTime() : NaN;
    if (!Number.isFinite(end)) return;
    let timer;
    const check = () => {
      clearTimeout(timer);
      const left = end - Date.now();
      if (left <= 0) return setExpired(true);
      timer = setTimeout(check, Math.min(left, 2 ** 31 - 1)); // setTimeout can't wait longer than ~24 days
    };
    check();
    const onVisible = () => document.visibilityState === "visible" && check(); // a phone that slept
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [until]);

  return expired ? fallback : children;
}
