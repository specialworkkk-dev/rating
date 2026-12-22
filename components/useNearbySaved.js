"use client";

import { useCallback, useSyncExternalStore } from "react";
import { toggleId } from "@/lib/nearbyUi";

// The customer's saved products live on their own phone (no login, nothing sent to us).
const KEY = "nb_saved";
const EVT = "nb-saved";
const EMPTY = [];
let last = null;

function read() {
  try {
    const raw = localStorage.getItem(KEY) || "[]";
    if (last && last.raw === raw) return last.list; // the same array each time, so React doesn't redraw for nothing
    const parsed = JSON.parse(raw);
    last = { raw, list: Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : EMPTY };
    return last.list;
  } catch {
    return EMPTY;
  }
}

function subscribe(cb) {
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVT, cb);
    window.removeEventListener("storage", cb);
  };
}

export function useSaved() {
  const ids = useSyncExternalStore(subscribe, read, () => EMPTY);
  const toggle = useCallback((id) => {
    const adding = !read().includes(id);
    try {
      localStorage.setItem(KEY, JSON.stringify(toggleId(read(), id)));
    } catch {}
    window.dispatchEvent(new Event(EVT));
    if (adding) window.dispatchEvent(new Event("nb-engaged")); // saving a product is the best moment to suggest installing
  }, []);
  return { ids, has: (id) => ids.includes(id), toggle };
}

/** Send a text with the phone's own share sheet (WhatsApp, Telegram…), or open WhatsApp with it. */
export async function shareOut({ title, text, url }) {
  try {
    if (navigator.share) {
      await navigator.share({ title, text, url });
      return;
    }
  } catch (e) {
    if (e?.name === "AbortError") return;
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
}
