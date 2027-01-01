"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import NearbyShell from "@/components/NearbyShell";
import { askLook } from "@/components/look/LkMark";
import { cleanNbLang, NB_COOKIE, nbt } from "@/lib/nearbyLang";

/** The language of this phone: the one it chose (a cookie), else its own (Hindi or Gujarati), else English. */
function phoneLang() {
  const chosen = document.cookie.split("; ").find((c) => c.startsWith(`${NB_COOKIE}=`))?.split("=")[1];
  if (chosen) return cleanNbLang(chosen);
  const asked = (navigator.language || "").toLowerCase();
  return asked.startsWith("hi") ? "hi" : asked.startsWith("gu") ? "gu" : "en";
}

/**
 * "No discounts here" page. It is built once (reading the cookie here would make the whole /nearby section rebuilt on every visit),
 * so it opens in English and switches to the visitor's language right after it appears. It is a rare page.
 */
export default function NbNotFound() {
  const [lang, setLang] = useState("en");
  const [look, setLook] = useState({ on: null, at: 0 }); // not known until the answer comes (this page is built once)
  const [ready, setReady] = useState(false); // until then nothing is drawn, or it would open in one look and jump to the other
  useEffect(() => {
    setLang(phoneLang());
    const slow = setTimeout(() => setReady(true), 4000);
    askLook().then((l) => {
      setLook(l);
      setReady(true);
    });
    return () => clearTimeout(slow);
  }, []);
  const t = nbt(lang);
  return (
    <div className={ready ? "" : "invisible"}>
    <NearbyShell lang={lang} look={look.on} lookAt={look.at}>
      <div className="space-y-3 rounded-3xl bg-white px-5 py-10 text-center shadow-sm ring-1 ring-stone-200">
        <p className="text-4xl" aria-hidden="true">🏷️</p>
        <h1 className="text-xl font-bold">{t.nfTitle}</h1>
        <p className="text-sm text-stone-600">{t.nfText}</p>
        <Link prefetch={false} href="/nearby" className="inline-block rounded-2xl bg-emerald-700 px-5 py-3 font-bold text-white">{t.nfBtn}</Link>
      </div>
    </NearbyShell>
    </div>
  );
}
