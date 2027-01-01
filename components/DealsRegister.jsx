"use client";

import { useEffect } from "react";
import { useBackRefresh } from "@/components/useBackRefresh";

/** Registers the service worker for one shop's products page (scope: just that page). */
export default function DealsRegister({ slug }) {
  useBackRefresh();
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/deals-sw.js", { scope: `/deals/${slug}`, updateViaCache: "none" }).catch(() => {});
  }, [slug]);
  return null;
}
