"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { LANG_COOKIE } from "@/lib/ownerLang";

// The language of this phone is one cookie, shared by every app on this address. This is the only place that writes it.

/** Forget the owner app's pages saved on this phone (public/sw.js): they are in the old language, or belong to whoever was logged in. */
export function forgetPages() {
  try {
    for (const name of ["rb-pages-v1", "rb-pages-v2"]) caches?.delete(name).catch(() => {});
    navigator.serviceWorker?.controller?.postMessage({ type: "rb-clear" });
  } catch {}
}

/** The language chosen on this phone, or "" when none ever was. */
export const chosenLang = () => document.cookie.split("; ").find((c) => c.startsWith(`${LANG_COOKIE}=`))?.split("=")[1] || "";

/** Choose the language, for a year. The caller then loads its page again. */
export function setPhoneLang(id) {
  document.cookie = `${LANG_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
  forgetPages();
}

/**
 * Keeps an open page in the phone's language: when it was changed in another of the apps or tabs, everything on this page is fetched again in the
 * new one (without this, the next screen came in the new language inside a frame still in the old one). `lang`: what the page is drawn in, or null.
 */
export function useLangWatch(lang) {
  const router = useRouter();
  const path = usePathname();
  const tried = useRef("");
  useEffect(() => {
    if (!lang) return;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      const now = chosenLang();
      if (!now || now === lang) return void (tried.current = "");
      if (tried.current === now) return; // asked already, and the page stays as it is: never round in circles
      tried.current = now;
      router.refresh();
    };
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    };
  }, [lang, path, router]);
}
