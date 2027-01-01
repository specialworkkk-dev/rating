"use client";

import { useSyncExternalStore } from "react";
import { keep } from "@/components/nearbyKeep";
import { teach } from "@/components/nearbyTaste";
import { addRecent, dropGone, liveRecent, removeRecent } from "@/lib/recentCore";

// "You were heading to": kept on the customer's own phone only (nothing is sent to us).
const KEY = "nb_recent";
const EVT = "nb-recent";
const EMPTY = [];
let last = null;
let mem = null; // when the phone blocks storage, it is kept for this visit only

const readRaw = () => {
  if (mem) return mem;
  try {
    const raw = localStorage.getItem(KEY) || "[]";
    if (last && last.raw === raw) return last.list; // the same array each time, so React doesn't redraw for nothing
    const parsed = JSON.parse(raw);
    last = { raw, list: Array.isArray(parsed) ? parsed : EMPTY };
    return last.list;
  } catch {
    return EMPTY;
  }
};

const write = (list) => {
  mem = keep(KEY, list) ? null : list;
  window.dispatchEvent(new Event(EVT));
};

/** The customer set off to this shop (with this product, or none). Never blocks or fails the tap. */
export function rememberHeading(shop, deal = null) {
  if (deal && !shop?.ad) teach("goProduct", { slug: shop?.slug, cat: deal.category });
  try {
    write(addRecent(liveRecent(readRaw()), shop, deal));
  } catch {}
}

export const forgetHeading = (slug) => write(removeRecent(readRaw(), slug));

/** Told by the shop's own page, which products it still has. */
export function pruneHeading(slug, liveIds) {
  const old = readRaw();
  const next = dropGone(old, slug, liveIds);
  if (next.some((e, i) => e !== old[i])) write(next);
}

const subscribe = (cb) => {
  // An entry is shown for a day: an app left open looks again when the customer comes back to it.
  const back = () => {
    if (document.visibilityState !== "visible") return;
    cacheIn = null;
    cb();
  };
  document.addEventListener("visibilitychange", back);
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => {
    document.removeEventListener("visibilitychange", back);
    window.removeEventListener(EVT, cb);
    window.removeEventListener("storage", cb);
  };
};

let cacheIn = null;
let cacheOut = EMPTY;
/** The shops still worth showing (same array until something changes). Empty on the server. */
export function useRecent() {
  return useSyncExternalStore(
    subscribe,
    () => {
      const raw = readRaw();
      if (raw === cacheIn) return cacheOut;
      cacheIn = raw;
      cacheOut = liveRecent(raw);
      return cacheOut.length ? cacheOut : EMPTY;
    },
    () => EMPTY
  );
}
