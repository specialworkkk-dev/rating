"use client";

import { useRouter } from "next/navigation";
import { LANG_COOKIE, LANGS } from "@/lib/ownerLang";
import { NB_LANGS } from "@/lib/nearbyLang";

/** EN · हिं · ગુ in the lari owner's top bar. The same choice, kept the same way, as components/LangSwitch.jsx. */
export default function LkLang({ lang, label }) {
  const router = useRouter();
  const pick = (id) => {
    document.cookie = `${LANG_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  };
  return (
    <div className="lk-langs" role="group" aria-label={label}>
      {LANGS.map((l) => (
        <button key={l.id} type="button" lang={l.id} aria-label={l.label} onClick={() => pick(l.id)} aria-pressed={lang === l.id}>{NB_LANGS.find((x) => x.id === l.id)?.short || l.label}</button>
      ))}
    </div>
  );
}
