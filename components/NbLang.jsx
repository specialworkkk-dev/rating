"use client";

import { createContext, useContext, useEffect, useMemo } from "react";
import { setPhoneLang, useLangWatch } from "@/components/phoneLang";
import { NB_LANGS, nbt } from "@/lib/nearbyLang";

const Ctx = createContext({ lang: "en", t: nbt("en"), look: false });

/** Gives the customer app's screens their language and words. The server picks the language (see NearbyShell). */
export function NbLangProvider({ lang, look = false, children }) {
  const value = useMemo(() => ({ lang, t: nbt(lang), look }), [lang, look]);
  useLangWatch(lang);
  useEffect(() => {
    document.documentElement.lang = lang; // for screen readers and the phone's own translate prompt
  }, [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** { lang, t, look }: the language, the app's words in it, and whether the new look is on (Admin → Deals). */
export const useNb = () => useContext(Ctx);

/** English / हिन्दी / ગુજરાતી. Remembered on the phone for a year; the page then loads again in that language. */
export function NbLangSwitch({ compact = false, className = "" }) {
  const { lang, t, look } = useNb();
  const pick = (id) => {
    if (id === lang) return;
    setPhoneLang(id);
    // The home page in a language lives at /nearby/l/<language> behind the scenes: go back to the plain address so the right one is picked.
    if (location.pathname.startsWith("/nearby/l/")) location.assign("/nearby");
    else location.reload();
  };
  if (look && compact)
    return (
      <div className={`lk-langs ${className}`} role="group" aria-label={t.language}>
        {NB_LANGS.map((l) => (
          <button key={l.id} type="button" lang={l.id} aria-label={l.label} onClick={() => pick(l.id)} aria-pressed={lang === l.id}>{l.short}</button>
        ))}
      </div>
    );
  return (
    <div className={`inline-flex items-center gap-1 ${className}`} role="group" aria-label={t.language}>
      {NB_LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          lang={l.id}
          onClick={() => pick(l.id)}
          aria-pressed={lang === l.id}
          className={`rounded-full font-bold transition active:scale-95 ${compact ? "nb-hit min-h-8 px-3 py-1 text-xs" : "min-h-10 px-4 py-2 text-sm"} ${lang === l.id ? "bg-amber-300 text-emerald-950" : compact ? "bg-white/10 text-white hover:bg-white/20" : "bg-white text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50"}`}
        >
          {compact ? l.short : l.label}
        </button>
      ))}
    </div>
  );
}
