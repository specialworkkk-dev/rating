"use client";

import { useEffect, useRef, useState } from "react";
import { useNb } from "@/components/NbLang";
import { forgetGuideFlags } from "@/components/nearbyGuide";
import { who } from "@/components/nearbyId";
import { REPORT_KINDS, reportChoices } from "@/lib/reportCore";

/**
 * "Something is wrong": a small button that opens the choices; one tap on a choice tells the admin. On a product (`deal`) all four, on a shop's page
 * the two about the shop. Drawn only while the admin has it switched on.
 */
export default function ReportProblem({ slug, deal = null }) {
  const { t, look } = useNb();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [state, setState] = useState(""); // "" | done | fail | off
  const box = useRef(null);
  const thanks = useRef(null);

  // The choices open near the bottom of a sheet: bring them above its buttons. The thank-you takes the focus, as the button that had it is gone.
  useEffect(() => {
    if (open && !state) box.current?.scrollIntoView({ block: "nearest" });
    if (state === "done") thanks.current?.focus({ preventScroll: true });
  }, [open, state]);

  async function send(kind) {
    setBusy(kind);
    setState("");
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 12_000); // a connection that never answers must not lock the buttons
    try {
      const res = await fetch("/api/nearby/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, kind, ...(deal ? { deal: deal.id } : {}), d: who() }), signal: ctl.signal });
      if (res.status === 410) {
        forgetGuideFlags(); // the admin has just switched it off
        return setState("off");
      }
      if (!res.ok) throw new Error("bad");
      setState("done");
    } catch {
      setState("fail");
    } finally {
      clearTimeout(timer);
      setBusy("");
    }
  }

  if (state === "off") return null;
  if (state === "done")
    return <p ref={thanks} tabIndex={-1} role="status" className={`outline-none ${look ? "lk-note lk-note-ok text-center" : "rounded-2xl bg-emerald-50 px-4 py-3 text-center text-sm font-bold text-emerald-900"}`} data-testid="report-done">{t.rpDone}</p>;
  return (
    <div ref={box} className="scroll-mb-32" data-testid="report">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={look ? "lk-text mx-auto block text-[0.9375rem]" : "mx-auto block min-h-11 px-3 text-sm font-bold text-stone-700 underline"} data-testid="report-open">{t.rpBtn}</button>
      {open && (
        <div role="group" aria-label={t.rpAsk} className="mt-1 space-y-2">
          <p className={look ? "lk-small text-center" : "text-center text-sm text-stone-600"}>{t.rpAsk}</p>
          <div className="grid grid-cols-2 gap-2">
            {reportChoices(Boolean(deal)).map((k) => (
              <button key={k} type="button" disabled={Boolean(busy)} onClick={() => send(k)} className={look ? "lk-btn !px-2 !text-[0.9375rem]" : "min-h-12 rounded-2xl bg-white px-2 py-2 text-sm font-extrabold text-stone-800 ring-1 ring-stone-300 active:scale-[0.98] disabled:opacity-60"} data-testid={`report-${k}`}>
                {t[REPORT_KINDS[k].word]}
              </button>
            ))}
          </div>
          {state === "fail" && <p role="alert" className={look ? "lk-note lk-note-bad" : "rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800"} data-testid="report-fail">{t.rpFail}</p>}
        </div>
      )}
    </div>
  );
}
