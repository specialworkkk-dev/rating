"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * The browser keeps admin pages for half a minute, so that switching between them is instant. After something is saved that
 * copy is out of date: the next page opened (or gone back to) is asked for again.
 */
export default function AdminFresh() {
  const router = useRouter();
  const path = usePathname();
  const query = String(useSearchParams());
  const saved = useRef(false);

  useEffect(() => {
    const real = window.fetch;
    const watched = (input, init) => {
      const sent = real.call(window, input, init);
      const writes = init?.method && !["GET", "HEAD"].includes(init.method.toUpperCase()) && String(input).startsWith("/api/admin/");
      return writes ? sent.finally(() => (saved.current = true)) : sent; // also when the answer is lost: it may have been saved
    };
    window.fetch = watched;
    return () => {
      if (window.fetch === watched) window.fetch = real;
    };
  }, []);

  useEffect(() => {
    if (!saved.current) return;
    saved.current = false;
    router.refresh();
  }, [path, query, router]);

  return null;
}
