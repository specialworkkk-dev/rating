"use client";

import { useEffect, useState } from "react";
import { speechLang } from "@/lib/ownerLang";

/**
 * 🔊 Reads the words aloud with the phone's own voice (free, nothing is sent
 * anywhere). Hidden when the phone has no voice for that language.
 */
export default function Speak({ text, lang = "en", label = "Listen", className = "" }) {
  const [ok, setOk] = useState(null); // null = not checked yet: the button holds its place, invisible, so nothing jumps
  const [on, setOn] = useState(false);
  const code = speechLang(lang);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return setOk(false);
    const check = () => {
      const v = window.speechSynthesis.getVoices();
      // Voices load late on some phones: show the button until we know there is none.
      setOk(v.length === 0 || v.some((x) => x.lang?.toLowerCase().replace("_", "-").startsWith(code.slice(0, 2))));
    };
    check();
    window.speechSynthesis.addEventListener?.("voiceschanged", check);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", check);
      window.speechSynthesis.cancel();
    };
  }, [code]);

  if (ok === false) return null;
  if (ok === null) {
    return (
      <span aria-hidden="true" className={`invisible inline-flex items-center gap-2 rounded-full px-4 py-2 text-base font-semibold ring-1 ring-transparent ${className}`}>
        <span>🔊</span>
        {label}
      </span>
    );
  }

  function toggle() {
    const s = window.speechSynthesis;
    if (on) {
      s.cancel();
      return setOn(false);
    }
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = code;
    u.rate = 0.9;
    u.onend = u.onerror = () => setOn(false);
    setOn(true);
    s.speak(u);
  }

  return (
    <button type="button" onClick={toggle} aria-pressed={on} className={`inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-base font-semibold text-ink ring-1 ring-stone-300 ${className}`}>
      <span aria-hidden="true">{on ? "⏹" : "🔊"}</span>
      {label}
    </button>
  );
}
