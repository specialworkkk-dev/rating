"use client";

import { useEffect } from "react";

/** Registers the service worker for one shop's products page (scope: just that page). */
export default function DealsRegister({ slug }) {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/deals-sw.js", { scope: `/deals/${slug}`, updateViaCache: "none" }).catch(() => {});
  }, [slug]);
  return null;
}
