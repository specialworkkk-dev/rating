"use client";

import { useRouter } from "next/navigation";
import { setPhoneLang, useLangWatch } from "@/components/phoneLang";
import { LANGS } from "@/lib/ownerLang";

/** Three big buttons: English, Hindi, Gujarati. Remembered on this phone for a year. */
export default function LangSwitch({ lang, label }) {
  const router = useRouter();
  useLangWatch(lang);
  const pick = (id) => {
    setPhoneLang(id);
    router.refresh();
  };
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
      <span className="text-lg" aria-hidden="true">
        🌐
      </span>
      {LANGS.map((l) => (
        <button
          key={l.id}
          type="button"
          onClick={() => pick(l.id)}
          aria-pressed={lang === l.id}
          className={`rounded-full px-4 py-2 text-base font-semibold ${lang === l.id ? "bg-stone-900 text-white" : "bg-white text-stone-700 ring-1 ring-stone-300"}`}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}
