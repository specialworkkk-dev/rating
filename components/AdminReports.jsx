"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { btnPrimary, btnSecondary, card, fmtDateTime } from "./ui";
import { fmtClock, fmtWeekday } from "@/lib/dealsHours";
import { fmtNum } from "@/lib/format";
import { formatINR } from "@/lib/pricing";
import { REPORT_KINDS } from "@/lib/reportCore";

const STATUS = { new: ["New", "bg-red-100 text-red-800"], again: ["Said again", "bg-amber-100 text-amber-900"], solved: ["Solved", "bg-emerald-100 text-emerald-800"] };
const price = (n) => (n == null ? "no price" : formatINR(n));

/** What the app shows at this moment, next to what the customer says is wrong. */
function Now({ r }) {
  const { shop: s, product: p, kind } = r;
  if (p) {
    if (p.now !== "live") return <p>{p.now === "deleted" ? "The product has been taken out of the app since." : p.now === "hidden" ? "The product is hidden in the app now." : "The offer has ended since."}</p>;
    if (kind === "price") return <p data-testid="report-prices">Price when reported: <b>{price(p.price)}</b> · in the app now: <b>{price(p.nowPrice)}</b>{p.price !== p.nowPrice ? " (changed since)" : ""}</p>;
    return <p>The product is still in the app.</p>;
  }
  if (!s) return null;
  if (kind === "closed") return <p>Opening hours in the app: <b>{s.hours ? `${fmtClock(s.hours.o)} to ${fmtClock(s.hours.c)}${s.hours.x != null ? `, closed on ${fmtWeekday(s.hours.x, "en", true)}` : ""}` : "not filled in"}</b></p>;
  return Number.isFinite(s.lat) && Number.isFinite(s.lng) ? <p><a className="font-medium text-sky-700 underline" href={`https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`} target="_blank" rel="noopener noreferrer">See where the app sends customers</a></p> : null;
}

/** What customers said is wrong, one card for each shop, product and problem. */
export default function AdminReports({ rows, solvedTab, seeShops }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  async function mark(id, solved) {
    setBusy(id);
    setErr("");
    try {
      const res = await fetch("/api/admin/reports", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, solved }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      router.refresh();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy("");
    }
  }

  if (!rows.length)
    return (
      <p className={`${card} text-center text-muted`} data-testid="no-reports">
        {solvedTab ? "Nothing marked as solved yet." : "✓ Nothing to check. When a customer says something is wrong it shows up here."}
      </p>
    );

  return (
    <div className="space-y-3">
      {err && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">{err}</p>}
      <ul className="space-y-3">
        {rows.map((r) => {
          const [label, tone] = STATUS[r.status];
          const kind = REPORT_KINDS[r.kind];
          const s = r.shop;
          return (
            <li key={r.id} className={`${card} space-y-3`} data-testid="report-row">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`rounded-full px-2.5 py-1 font-bold ${tone}`} data-testid="report-status">{label}</span>
                <b className="text-sm"><span aria-hidden="true">{kind.icon}</span> {kind.label}</b>
                <b className="ml-auto text-sm tabular-nums" data-testid="report-count">{fmtNum(r.count)} {r.count === 1 ? "customer" : "customers"}</b>
              </div>
              <div className="space-y-0.5 text-sm">
                {r.product && <p className="text-base font-semibold break-words" data-testid="report-product">{r.product.name}</p>}
                <p className="break-words">
                  {!s ? "(deleted shop)" : seeShops ? <Link href={`/app/admin/shops/${s.id}?tab=lari`} className="font-semibold underline underline-offset-2">{s.name}</Link> : <b>{s.name}</b>}
                  {s?.area && <span className="text-muted"> · {s.area}</span>}
                </p>
                <Now r={r} />
                {s && !s.live && <p className="text-muted">This shop is not in the customer app now.</p>}
              </div>
              <p className="text-xs text-muted">
                Last {fmtDateTime(r.lastAt)} · first {fmtDateTime(r.firstAt)}
                {r.status === "solved" && ` · solved ${fmtDateTime(r.solvedAt)}${r.solvedBy ? ` by ${r.solvedBy}` : ""}`}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={r.status === "solved" ? btnSecondary : btnPrimary} disabled={Boolean(busy)} onClick={() => mark(r.id, r.status !== "solved")}>
                  {busy === r.id ? "Saving…" : r.status === "solved" ? "Open again" : "✓ Mark as solved"}
                </button>
                {s?.live && <a className={btnSecondary} href={`/nearby/shop/${s.slug}`} target="_blank" rel="noopener noreferrer">See it as a customer</a>}
                {s?.phone && <a className={btnSecondary} href={`tel:${s.phone.replace(/[^\d+]/g, "")}`}>Call the shop</a>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
