"use client";

import { useEffect, useState } from "react";

/** A small message at the bottom ("Saved", "Copied"). Anything can show one with toast() from nearbyTap.js. Read out by screen readers. */
export default function NbToast() {
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    let timer;
    const show = (e) => {
      clearTimeout(timer);
      setMsg({ text: String(e.detail || ""), n: Date.now() });
      timer = setTimeout(() => setMsg(null), 2600);
    };
    window.addEventListener("nb-toast", show);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("nb-toast", show);
    };
  }, []);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-[75] flex justify-center lg:bottom-28">
      {msg?.text && (
        <p key={msg.n} className="nb-toast max-w-sm rounded-full bg-stone-900/95 px-4 py-2.5 text-center text-sm font-bold text-white shadow-xl ring-1 ring-white/10">
          {msg.text}
        </p>
      )}
    </div>
  );
}
