"use client";

import { useEffect, useMemo, useState } from "react";
import { istNow } from "@/lib/shopPageCore";

const dot = { veg: "border-emerald-600 text-emerald-600", nonveg: "border-red-600 text-red-600" };

function VegMark({ v }) {
  if (!v) return <span className="mt-1 size-4 shrink-0" />;
  return (
    <span className={`mt-1 flex size-4 shrink-0 items-center justify-center rounded-[3px] border-2 ${dot[v]}`} title={v === "veg" ? "Vegetarian" : "Non-vegetarian"}>
      <span className="size-1.5 rounded-full bg-current" />
    </span>
  );
}

// The customer's digital menu: section chips, search, veg filter. Items marked
// "sold out today" are hidden for that day only.
export default function MenuView({ sections, accent }) {
  const [q, setQ] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [today, setToday] = useState("");
  const [active, setActive] = useState(sections[0]?.id);
  useEffect(() => setToday(istNow().date), []);

  const hasVeg = useMemo(() => sections.some((s) => s.items.some((i) => i.veg)), [sections]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return sections
      .map((s) => ({
        ...s,
        items: s.items.filter((i) => (!i.soldOutOn || i.soldOutOn !== today) && (!vegOnly || i.veg === "veg") && (!needle || `${i.name} ${i.desc}`.toLowerCase().includes(needle))),
      }))
      .filter((s) => s.items.length);
  }, [sections, q, vegOnly, today]);

  // Highlight the chip of the section being read.
  useEffect(() => {
    const els = shown.map((s) => document.getElementById(`sec-${s.id}`)).filter(Boolean);
    if (!els.length || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (vis) setActive(vis.target.id.slice(4));
      },
      { rootMargin: "-120px 0px -70% 0px" }
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [shown]);

  const go = (id) => {
    setActive(id);
    document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div>
      <div className="sticky top-0 z-10 -mx-5 border-b border-stone-200 bg-white/95 px-5 pt-3 pb-2 backdrop-blur">
        <div className="flex gap-2">
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search the menu" aria-label="Search the menu" className="min-w-0 flex-1 rounded-full border border-stone-300 bg-stone-50 px-4 py-2 text-sm outline-none focus:border-stone-500" />
          {hasVeg && (
            <button type="button" aria-pressed={vegOnly} onClick={() => setVegOnly((v) => !v)} className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 text-sm font-medium ${vegOnly ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-stone-300 bg-white text-stone-600"}`}>
              <span className="size-3 rounded-sm border-2 border-emerald-600" /> Veg
            </button>
          )}
        </div>
        {shown.length > 1 && (
          <div className="no-scrollbar -mx-5 mt-2 flex gap-2 overflow-x-auto px-5 pb-1" role="tablist" aria-label="Menu sections">
            {shown.map((s) => (
              <button key={s.id} type="button" onClick={() => go(s.id)} className="shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium" style={active === s.id ? { background: accent.main, color: "#fff" } : { background: accent.soft, color: accent.deep }}>
                {s.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {shown.map((s) => (
        <section key={s.id} id={`sec-${s.id}`} className="scroll-mt-32 pt-6">
          <h2 className="flex items-center gap-3 text-lg font-bold" style={{ color: accent.deep }}>
            {s.name}
            <span className="h-px flex-1" style={{ background: accent.soft }} />
          </h2>
          <ul className="mt-2 divide-y divide-stone-100">
            {s.items.map((i) => (
              <li key={i.id} className="flex gap-3 py-3.5">
                <VegMark v={i.veg} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{i.name}</p>
                  {i.desc && <p className="mt-0.5 text-sm text-stone-500">{i.desc}</p>}
                </div>
                {i.price && (
                  <p className="shrink-0 font-semibold tabular-nums" style={{ color: accent.main }}>
                    {/^[\d.,/ ]+$/.test(i.price) ? "₹" : ""}
                    {i.price}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {shown.length === 0 && <p className="py-16 text-center text-stone-500">{q || vegOnly ? "Nothing matches. Try a different search." : "The menu is being updated. Please check back soon."}</p>}
    </div>
  );
}
