"use client";

import { useState } from "react";
import { boostCover } from "@/lib/boostCore";
import { fmtRs } from "@/lib/dealsBillingCore";

const LOCALE = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" };
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v && k in v ? v[k] : `{${k}}`));

/**
 * "Your products end before your boost does", with one button that keeps them till then at the same prices. Nothing is drawn when the products
 * last long enough. `onKeep(ids, lastDay)` keeps them and resolves to how many it managed; nothing is ever kept without that tap, because a
 * product may be sold out and (on per-product pricing) extra days cost money, shown here first. `w` = the words (bstCov*).
 */
export default function BoostCover({ w, lang = "en", boost, products, today, maxDays, price = 0, onKeep, addHref = null }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [keptTill, setKeptTill] = useState(null);
  const cover = boost ? boostCover({ products, startsOn: boost.startsOn, endsOn: boost.endsOn, today, maxDays }) : null;
  const day = (d) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString(LOCALE[lang] || "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

  async function keep() {
    setBusy(true);
    setFailed(false);
    const n = cover.keep.length;
    const till = cover.target;
    const done = await onKeep(cover.keep, till).catch(() => 0);
    setBusy(false);
    if (done === n) setKeptTill(till);
    else setFailed(true);
  }

  // Said only while the products still last that long: one removed afterwards brings the warning back.
  if (keptTill && (!cover || (!cover.keep.length && cover.until >= keptTill))) {
    return (
      <div className="space-y-1 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-900 ring-1 ring-emerald-200" role="status" data-testid="boost-cover-done">
        <p>✓ {fill(w.bstCovDone, { d: day(keptTill) })}</p>
        {cover && <p className="font-normal">{fill(w.bstCovMax, { n: maxDays })}</p>}
      </div>
    );
  }
  if (!cover) return null;

  const head = cover.state === "none" ? w.bstCovNone : cover.state === "tonight" ? w.bstCovTonight : w.bstCovEnds;
  return (
    <div className="space-y-2 rounded-2xl bg-amber-50 px-4 py-3 text-amber-950 ring-1 ring-amber-300" role="status" data-testid="boost-cover">
      <p className="text-sm font-bold">⚠ {fill(head, { a: cover.until ? day(cover.until) : "", b: day(cover.endsOn) })}</p>
      <p className="text-sm">{boost.type === "banner" ? w.bstCovBan : w.bstCovFeat}</p>
      {cover.keep.length > 0 ? (
        <>
          <button type="button" onClick={keep} disabled={busy} className="w-full rounded-xl bg-ink px-4 py-3 text-base font-bold text-white disabled:opacity-60" data-testid="boost-keep">
            {busy ? w.bstCovBusy : fill(w.bstCovKeep, { d: day(cover.target) })}
          </button>
          {price > 0 && <p className="text-sm font-semibold" data-testid="boost-keep-cost">{fill(w.bstCovCost, { d: cover.extraDays, p: fmtRs(Math.round(price * 100)), a: fmtRs(Math.round(cover.extraDays * price * 100)) })}</p>}
          {cover.target < cover.endsOn && <p className="text-xs">{fill(w.bstCovMax, { n: maxDays })}</p>}
        </>
      ) : (
        cover.state !== "none" && <p className="text-xs">{cover.target < cover.startsOn ? fill(w.bstCovBefore, { d: day(cover.startsOn) }) : fill(w.bstCovMax, { n: maxDays })}</p>
      )}
      {cover.state === "none" && addHref && (
        <a href={addHref} className="inline-flex rounded-xl border border-amber-400 bg-white px-4 py-2.5 text-sm font-bold">
          {w.bstCovAdd}
        </a>
      )}
      {failed && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{w.bstCovFail}</p>}
    </div>
  );
}
