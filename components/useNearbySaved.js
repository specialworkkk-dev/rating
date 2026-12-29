"use client";

import { useCallback, useSyncExternalStore } from "react";
import { react, toast } from "@/components/nearbyTap";
import { note, teach } from "@/components/nearbyTaste";
import { dropCopy, keepCopy } from "@/components/nearbySavedCopies";
import { useNb } from "@/components/NbLang";
import { toggleId } from "@/lib/nearbyUi";

// The customer's saved products live on their own phone (no login, nothing sent to us).
const KEY = "nb_saved";
const EVT = "nb-saved";
const EMPTY = [];
let last = null;
let mem = null; // when the phone blocks storage (private mode, some in-app browsers), saved products are kept for this visit only

function read() {
  if (mem) return mem;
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
  const { t } = useNb();
  const ids = useSyncExternalStore(subscribe, read, () => EMPTY);
  // `deal` (the product) is kept beside its id, so it can be shown in Saved even when the list on the phone doesn't carry it.
  const toggle = useCallback((id, deal = null, shop = null) => {
    const adding = !read().includes(id);
    const about = { id, cat: deal?.category, slug: (shop || deal?.shop)?.slug };
    if (!(shop || deal?.shop)?.ad) teach(adding ? "save" : "unsave", about);
    if (adding) {
      note("act_save");
      keepCopy(deal, shop || deal?.shop);
    } else dropCopy(id);
    const next = toggleId(read(), id);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      mem = next;
    }
    window.dispatchEvent(new Event(EVT));
    toast(adding ? t.toastSaved : t.toastRemoved);
    react(id, adding ? "like" : "unlike"); // an anonymous +1 / -1 on that product, so its owner can see how many people like it
    if (adding) window.dispatchEvent(new Event("nb-engaged")); // saving a product is the best moment to suggest installing
  }, [t]);
  return { ids, has: (id) => ids.includes(id), toggle };
}

/**
 * Send a text with the phone's own share sheet (WhatsApp, Telegram…). Where there is none: on a phone, open WhatsApp with it;
 * on a computer, copy it (and say so with `copied`), because opening WhatsApp Web unasked is surprising.
 */
export async function shareOut({ title, text, url, copied = "" }) {
  try {
    if (navigator.share) {
      await navigator.share(url && text.includes(url) ? { title, text } : { title, text, url }); // never the link twice
      return;
    }
  } catch (e) {
    if (e?.name === "AbortError") return;
  }
  const full = url && !text.includes(url) ? `${text} ${url}` : text;
  if (!/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
    try {
      await navigator.clipboard.writeText(full);
      if (copied) toast(copied);
      return;
    } catch {}
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(full)}`, "_blank", "noopener,noreferrer");
}
