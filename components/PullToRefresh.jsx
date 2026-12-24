"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useNb } from "@/components/NbLang";

const TRIGGER = 70; // how far (pixels, after the finger's travel is halved) the page must be pulled
const MAX = 110;

/**
 * Pull the page down from the top to refresh it: the gesture people know from other apps. Only in the installed app
 * (opened from the home screen), where the browser's own pull-to-refresh does not exist. In a normal browser tab the
 * browser already does it, so this stays out of the way. The page itself decides what "refresh" means by answering the
 * `nb-refresh` event (the home page reloads its shop list); any other page simply reloads its data.
 */
export default function PullToRefresh() {
  const { t } = useNb();
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [busy, setBusy] = useState(false);
  const state = useRef({ y0: null, dist: 0, busy: false });

  useEffect(() => {
    let standalone = false;
    try {
      standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    } catch {}
    if (!standalone) return;
    const root = document.documentElement;
    root.classList.add("nb-standalone");
    const s = state.current;

    const start = (e) => {
      const blocked = s.busy || e.touches.length !== 1 || window.scrollY > 0 || document.body.style.overflow === "hidden" || e.target.closest?.('[role="dialog"], input, textarea');
      s.y0 = blocked ? null : e.touches[0].clientY;
      s.dist = 0;
    };
    const move = (e) => {
      if (s.y0 == null) return;
      const dy = e.touches[0].clientY - s.y0;
      if (dy <= 0 || window.scrollY > 0) {
        if (s.dist) setPull(0);
        s.dist = 0;
        if (dy <= 0) s.y0 = null;
        return;
      }
      s.dist = Math.min(MAX, dy * 0.5);
      if (e.cancelable) e.preventDefault(); // we own this drag now: the page must not scroll or bounce under the finger
      setPull(s.dist);
    };
    const end = async () => {
      const dist = s.dist;
      s.y0 = null;
      s.dist = 0;
      if (dist < TRIGGER) return setPull(0);
      s.busy = true;
      setBusy(true);
      setPull(TRIGGER * 0.8);
      const detail = { handled: false, promise: null };
      window.dispatchEvent(new CustomEvent("nb-refresh", { detail }));
      if (!detail.handled) router.refresh();
      await Promise.allSettled([detail.promise, new Promise((r) => setTimeout(r, 600))]); // show it long enough to be seen
      s.busy = false;
      setBusy(false);
      setPull(0);
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchmove", move, { passive: false });
    window.addEventListener("touchend", end, { passive: true });
    window.addEventListener("touchcancel", end, { passive: true });
    return () => {
      root.classList.remove("nb-standalone");
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchmove", move);
      window.removeEventListener("touchend", end);
      window.removeEventListener("touchcancel", end);
    };
  }, [router]);

  const on = pull > 0 || busy;
  const ready = pull >= TRIGGER;
  return (
    <div
      data-testid="ptr"
      data-state={busy ? "busy" : ready ? "ready" : pull > 0 ? "pull" : "idle"}
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed top-14 left-1/2 z-20 -ml-5"
      style={{ transform: `translateY(${Math.max(0, pull) - 48}px)`, opacity: on ? Math.min(1, pull / 40 || 1) : 0, transition: pull && !busy ? "none" : "transform 250ms var(--nb-ease, ease), opacity 250ms" }}
    >
      <span className="grid size-10 place-items-center rounded-full bg-white shadow-lg ring-1 ring-stone-200">
        <svg viewBox="0 0 24 24" className={`size-5 fill-none stroke-emerald-700 ${busy ? "animate-spin motion-reduce:animate-none" : ""}`} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={busy ? undefined : { transform: `rotate(${(pull / TRIGGER) * 180}deg)` }}>
          {busy ? <path d="M12 3a9 9 0 1 0 9 9" /> : <path d="M12 5v14M6 13l6 6 6-6" />}
        </svg>
      </span>
      <span className="sr-only">{busy ? t.ptrRefreshing : ready ? t.ptrRelease : t.ptrPull}</span>
    </div>
  );
}
