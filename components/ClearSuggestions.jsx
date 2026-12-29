"use client";

import { useEffect, useState } from "react";
import { clearTaste, readProfile } from "@/components/nearbyTaste";

/** "Clear my suggestions": shown only when this phone has learnt something (lib/feedCore.js). */
export default function ClearSuggestions({ label, done }) {
  const [state, setState] = useState("none"); // none | has | cleared
  useEffect(() => {
    const p = readProfile();
    if (Object.keys(p.c).length || Object.keys(p.s).length || Object.keys(p.seen).length) setState("has");
  }, []);
  if (state === "none") return null;
  if (state === "cleared") return <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900">{done}</p>;
  return (
    <button type="button" onClick={() => { clearTaste(); setState("cleared"); }} className="min-h-11 rounded-full bg-stone-200 px-5 text-sm font-bold text-stone-800 active:scale-95" data-testid="clear-suggestions">
      {label}
    </button>
  );
}
