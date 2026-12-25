"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { visit } from "@/components/nearbyTap";

let release = null; // lets the running page change finish as soon as the new page is on screen

/**
 * Slide to the next page (forward: from the right; back: from the left) using the browser's own View Transitions.
 * The old page is photographed, the new page is let in, and the browser animates between the two. Browsers without the
 * feature (or people who asked for less motion) simply switch pages as before. Never blocks navigation: if the new page is
 * slow, it is let in after 1.5 s anyway.
 */
export function beginNav(dir) {
  try {
    if (typeof document === "undefined" || !document.startViewTransition) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    release?.();
    const html = document.documentElement;
    html.dataset.nbNav = dir;
    let done;
    const wait = new Promise((r) => (done = r));
    release = done;
    const timer = setTimeout(done, 1500);
    const vt = document.startViewTransition(() => wait);
    const clear = () => {
      clearTimeout(timer);
      if (html.dataset.nbNav === dir) delete html.dataset.nbNav;
    };
    vt.finished.then(clear, clear);
    vt.ready.catch(() => {}); // a skipped transition is not an error
  } catch {}
}

/** Mounted once for the whole customer app (in its layout): marks which way a tapped link goes, and ends the transition once the page has changed. */
export default function NbNav() {
  const path = usePathname();
  useEffect(() => visit(), []); // once a day per phone: an anonymous "the app was opened" count
  useEffect(() => {
    release?.();
    release = null;
  }, [path]);
  useEffect(() => {
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest?.("a[data-nav]");
      if (!a || (a.target && a.target !== "_self")) return;
      let url;
      try {
        url = new URL(a.href, location.href);
      } catch {
        return;
      }
      if (url.origin !== location.origin || url.pathname === location.pathname) return; // same page: nothing to slide to
      beginNav(a.dataset.nav === "back" ? "back" : "forward");
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);
  return null;
}
