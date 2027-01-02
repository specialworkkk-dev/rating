"use client";

import { useCallback, useEffect, useState } from "react";
import { chromeIntentUrl, closeBar, countVisit, detectInstall, dismiss, markDone, readState } from "@/lib/nearbyInstall";

// Where this phone remembers "Not now" / "installed". Each app (customers, lari wala) keeps its own, so one never silences the other.
let KEY = "nb_inst";

// The browser's install button arrives as an event, maybe before any screen is ready: keep it here for everyone.
let deferred = null;
const subs = new Set();
const tell = () => subs.forEach((f) => f());
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    tell();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    save(markDone(load()));
    tell();
  });
}

const load = () => {
  try {
    return readState(localStorage.getItem(KEY));
  } catch {
    return readState(null);
  }
};
const save = (s) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
};

const standalone = () => window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

/** What can be offered on this phone, and the actions. `kind`: installed | prompt | ios | inapp | menu | none | null (not known yet). */
export function useNearbyInstall(storageKey = "nb_inst") {
  KEY = storageKey;
  const [kind, setKind] = useState(null);
  const [waited, setWaited] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 6000); // some Android browsers never send the button: then show the menu steps
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const read = () => {
      const s = load();
      const app = standalone();
      // Opened as an app: remember it, so the browser on the same phone stops asking too. Offered by the browser again: it was removed.
      if (app && !s.done) save(markDone(s));
      if (!app && deferred && s.done) save({ ...s, done: false });
      setKind(detectInstall({ ua: navigator.userAgent, standalone: app, done: s.done, hasPrompt: Boolean(deferred), maxTouchPoints: navigator.maxTouchPoints || 0, waited }));
    };
    read();
    subs.add(read);
    return () => subs.delete(read);
  }, [waited]);

  // Chrome on Android can say that the real app is on this phone (the manifests name themselves in "related_applications"): then nobody is asked to install it.
  useEffect(() => {
    if (standalone()) return;
    navigator.getInstalledRelatedApps?.().then(
      (apps) => {
        if (!apps.length || deferred || load().done) return;
        save(markDone(load()));
        tell();
      },
      () => {}
    );
  }, []);

  const install = useCallback(async () => {
    if (!deferred) return "none";
    const e = deferred;
    deferred = null;
    e.prompt();
    const { outcome } = await e.userChoice.catch(() => ({ outcome: "dismissed" }));
    if (outcome === "accepted") save(markDone(load()));
    tell();
    return outcome;
  }, []);

  /** "I already have it": an iPhone can't tell the browser that the app is there, so the customer can. */
  const have = useCallback(() => {
    save(markDone(load()));
    tell();
  }, []);

  return { kind, install, have, standalone: kind === "installed" && standalone(), openInChrome: () => (window.location.href = chromeIntentUrl(window.location.href)) };
}

export const installState = { load, save, dismiss, closeBar, countVisit, markDone };
