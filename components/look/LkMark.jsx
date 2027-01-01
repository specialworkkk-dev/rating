"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { noteOpts } from "@/components/nearbyOptsAt";

/** The look the customer app has now, from the server: { on, at } (at: when it was last changed). `on` is null when that can't be known. */
export const askLook = () =>
  fetch("/api/nearby/look", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    .then((r) => ({ on: r?.on ?? null, at: Number(r?.at) || 0 }));

let newest = 0; // the latest change this open app has heard of
let tries = { at: 0, n: 0 };
let askedAt = 0;

/**
 * Marks the page as drawn in the new look (or not), so a page still loading shows the right shapes. In the customer app it also keeps an app
 * that stays open in step with the admin's switch: whenever a page turns out to be older than the last change (the home page kept from
 * before, after a step back; an app opened again from the background; a pull to refresh) it is fetched again, and the customer's place stays.
 * `optsAt`: when any of the admin's switches was last changed, as the page knows it (components/nearbyOptsAt.js).
 */
export default function LkMark({ on, at = 0, optsAt = 0, watch = true }) {
  const router = useRouter();
  useEffect(() => noteOpts(optsAt), [optsAt]);
  useEffect(() => {
    if (on == null) return; // not known yet
    document.documentElement.dataset.lk = on ? "1" : "0";
  }, [on]);

  useEffect(() => {
    if (!watch || on == null) return;
    const settle = () => {
      if (at >= newest) return void (newest = at);
      if (document.querySelector('[role="dialog"]')) return; // reading a product: next time
      if (tries.at !== newest) tries = { at: newest, n: 0 };
      if (tries.n++ < 3) router.refresh(); // never round in circles
    };
    const ask = async () => {
      if (Date.now() - askedAt < 3000) return;
      askedAt = Date.now();
      const r = await askLook();
      newest = Math.max(newest, r.at);
      settle();
    };
    const back = () => document.visibilityState === "visible" && ask();
    const shown = (e) => e.persisted && ask(); // the browser brought back a page it had put away
    settle();
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pageshow", shown);
    window.addEventListener("nb-refresh", ask);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("pageshow", shown);
      window.removeEventListener("nb-refresh", ask);
    };
  }, [on, at, watch, router]);
  return null;
}
