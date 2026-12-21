"use client";

import { useEffect } from "react";

// On the offers page: if the visitor came from the owner's Instagram / Facebook
// / WhatsApp link (?from=...), remember where, and count the visit once.
// No cookies, nothing personal: just the source name in this browser tab.
const SOURCES = ["instagram", "facebook", "whatsapp", "card"];

export default function LinkSource({ slug }) {
  useEffect(() => {
    try {
      const from = new URLSearchParams(window.location.search).get("from");
      if (!SOURCES.includes(from)) return;
      sessionStorage.setItem(`rb_src_${slug}`, from);
      const done = `rb_srcv_${slug}_${from}`;
      if (sessionStorage.getItem(done)) return;
      sessionStorage.setItem(done, "1");
      fetch("/api/offers/visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, from }),
        keepalive: true,
      }).catch(() => {});
    } catch {}
  }, [slug]);
  return null;
}
