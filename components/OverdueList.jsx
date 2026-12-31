"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import FeeActions from "@/components/FeeActions";
import { btnSecondary, card } from "@/components/ui";
import { addMonthToKey, fmtRs } from "@/lib/dealsBillingCore";
import { istToday } from "@/lib/dealsCore";

const dayName = (k) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${k}T00:00:00Z`));

const keyOf = (r) => `${r.shopId}|${r.due}`;

/** How many monthly dates have passed since (and including) the one it was due on. */
const monthsMissed = (due, today) => {
  let n = 0;
  while (n < 120 && addMonthToKey(due, n) < today) n++;
  return n;
};

/**
 * One page of the shops whose fixed monthly payment is late (`count` shops and `rupees` are over all pages).
 * "Mark paid" moves the due date a month on and the shop leaves the list.
 */
export default function OverdueList({ rows: fromServer, count, rupees, canMark, canStop }) {
  const router = useRouter();
  const [gone, setGone] = useState(() => new Set()); // just marked paid: left out until the server's fresh list arrives, which no longer has them
  const rows = fromServer.filter((r) => !gone.has(keyOf(r)));
  const paidNow = fromServer.filter((r) => gone.has(keyOf(r)));
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);

  async function paid(r) {
    setBusy(r.shopId);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/deals/shops/${r.shopId}/fee/paid`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ due: r.due, fee: r.fee }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setGone((x) => new Set(x).add(keyOf(r)));
      setMsg({ ok: true, text: `${r.name} marked paid. Next payment due ${dayName(json.due)}.` });
      setAsk(null);
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(null);
    }
  }

  const left = count - paidNow.length;
  const total = Math.round(rupees * 100) - paidNow.reduce((t, r) => t + Math.round(r.fee * 100), 0);
  return (
    <div className="space-y-4">
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
      {left <= 0 ? (
        <p className="rounded-2xl bg-emerald-50 px-4 py-8 text-center text-sm font-medium text-emerald-800" data-testid="overdue-empty">No overdue payments. Everyone is up to date. ✅</p>
      ) : (
        <>
          <section className={`${card} flex flex-wrap items-baseline justify-between gap-2`} data-testid="overdue-total">
            <p className="text-3xl font-bold">{fmtRs(total)}</p>
            <p className="text-sm text-muted">{left} shop{left === 1 ? "" : "s"} overdue</p>
          </section>
          {rows.length === 0 && <p className="text-sm text-muted">Loading the next shops…</p>}
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.shopId} className={`${card} !p-4`} data-testid="overdue-row">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="min-w-0 flex-1 max-sm:basis-full">
                    <Link href={`/app/admin/shops/${r.shopId}?tab=lari`} className="font-semibold underline">{r.name}</Link>
                    <p className="text-sm text-muted">
                      {r.contact && <span>{r.contact} · </span>}
                      {r.phone ? <a href={`tel:${r.phone.replace(/[^\d+]/g, "")}`} className="underline">{r.phone}</a> : <span>no phone saved</span>}
                      {r.phone2 && <> · <a href={`tel:${r.phone2.replace(/[^\d+]/g, "")}`} className="underline">{r.phone2}</a></>}
                    </p>
                  </div>
                  <p className="text-xl font-bold">{fmtRs(Math.round(r.fee * 100))}</p>
                  <p className="text-sm font-semibold text-red-700">
                    due {dayName(r.due)}{!r.stopped && <> · {r.daysLate} day{r.daysLate === 1 ? "" : "s"} late</>}
                    {!r.stopped && monthsMissed(r.due, istToday()) > 1 && <span className="block text-xs">{monthsMissed(r.due, istToday())} monthly payments missed</span>}
                  </p>
                  {canMark && !r.stopped &&
                    (ask === r.shopId ? (
                      <span className="flex gap-2">
                        <button type="button" disabled={busy === r.shopId} onClick={() => paid(r)} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">{busy === r.shopId ? "…" : "Yes, paid"}</button>
                        <button type="button" onClick={() => setAsk(null)} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>Cancel</button>
                      </span>
                    ) : (
                      <button type="button" onClick={() => setAsk(r.shopId)} className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white">Mark paid</button>
                    ))}
                  {r.desk && <FeeActions d={r.desk} canStop={canStop} />}
                </div>
              </li>
            ))}
          </ul>
          {canMark && <p className="text-xs text-muted">Mark paid moves the next due date one month on from today, and the shop leaves this list. To set a different date, open the shop’s Deals tab.</p>}
        </>
      )}
    </div>
  );
}
