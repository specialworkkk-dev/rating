"use client";

import { useEffect } from "react";

/** Registers the Nearby Deals service worker (its own scope, /nearby and below, so it never touches the shop or rating pages). */
export default function NearbyRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/nearby-sw.js", { scope: "/nearby", updateViaCache: "none" }).catch(() => {});
  }, []);
  return null;
}
