"use client";

/**
 * The 3D price tag in the home banner: a tag that swings in depth with a shine across it, and little product bubbles
 * that float around it. Pure CSS (see "nb-" in globals.css), so it costs no extra code to download, and it stands still
 * for people who asked their phone for less motion.
 */
import { useNb } from "@/components/NbLang";

export default function NearbyHero3D({ percent }) {
  const { t } = useNb();
  const layer = (z, tone) => <span aria-hidden="true" className={`absolute inset-0 rounded-[1.6rem] ${tone}`} style={{ transform: `translateZ(${z}px)` }} />;
  return (
    <div className="nb-scene relative h-28 w-28 shrink-0" aria-hidden="true">
      <div className="nb-sway relative size-full">
        {layer(-14, "bg-amber-900")}
        {layer(-9, "bg-amber-800")}
        {layer(-4, "bg-amber-600")}
        <div className="nb-shine absolute inset-0 grid place-items-center rounded-[1.6rem] bg-gradient-to-br from-amber-200 via-amber-400 to-amber-500 text-center text-emerald-950 shadow-2xl ring-2 ring-white/60">
          <span className="absolute top-2 left-3 size-2.5 rounded-full bg-amber-200 shadow-inner ring-2 ring-amber-700/40" />
          <span className="mt-3 block" style={{ transform: "translateZ(34px)" }}>
            <span className="block text-[10px] leading-none font-extrabold tracking-[0.2em] text-emerald-900">{t.tagTop}</span>
            <span className="block text-[2.3rem] leading-[1.05] font-black tracking-tight drop-shadow">{percent ? percent : "%"}<span className="text-2xl">{percent ? "%" : ""}</span></span>
            <span className="block text-sm leading-none font-black tracking-widest text-emerald-900">{t.tagBottom}</span>
          </span>
        </div>
      </div>
      <span className="nb-float absolute -top-3 -left-4 grid size-9 place-items-center rounded-full bg-white text-lg shadow-lg" style={{ "--d": "0s" }}>🥛</span>
      <span className="nb-float absolute -right-4 top-5 grid size-9 place-items-center rounded-full bg-white text-lg shadow-lg" style={{ "--d": "-1.4s" }}>🍎</span>
      <span className="nb-float absolute -bottom-3 left-0 grid size-9 place-items-center rounded-full bg-white text-lg shadow-lg" style={{ "--d": "-2.6s" }}>💊</span>
    </div>
  );
}
