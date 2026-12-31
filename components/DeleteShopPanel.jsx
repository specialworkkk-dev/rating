"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmtDay, TYPE_NAMES } from "@/lib/boostCore";
import { fmtRs } from "@/lib/dealsBillingCore";
import { fmtNum } from "@/lib/format";
import { btnSecondary, card } from "./ui";

/** Admin: download a copy of a shop's data, then delete the shop and everything stored for it. */
export default function DeleteShopPanel({ shop, counts, money: initialMoney }) {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const matches = typed.trim().toLowerCase() === shop.slug;
  const [made, setMade] = useState(null); // "xlsx" | "csv": the closing report has been downloaded
  const [making, setMaking] = useState("");
  const [reportError, setReportError] = useState("");
  const [skip, setSkip] = useState(false); // only offered when the report could not be made
  const [money, setMoney] = useState(initialMoney); // what is still open with this shop (lib/shopMoney.js)
  const [settled, setSettled] = useState(false); // "I have noted the money back"
  const ready = (Boolean(made) || skip) && (!(money?.refund > 0) || settled);

  // The report is fetched here (not opened as a link), so we know it really was made before the delete button turns on.
  async function makeReport(format) {
    if (making) return;
    setMaking(format);
    setReportError("");
    try {
      const res = await fetch(`/api/admin/shops/${shop.id}/report?format=${format}`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Couldn’t make the report");
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "")?.[1] || `${shop.slug}-closing-report.${format}`;
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setMade(format);
    } catch (err) {
      setReportError(err.message || "Couldn’t make the report");
    } finally {
      setMaking("");
    }
  }

  async function remove(e) {
    e.preventDefault();
    if (!matches || busy) return;
    setBusy(true);
    setError("");
    const res = await fetch(`/api/admin/shops/${shop.id}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: typed, refundSeen: money?.refund || 0, ...(skip && !made ? { withoutReport: true } : {}) }),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    if (!res?.ok) {
      setBusy(false);
      if (json?.money) {
        setMoney(json.money); // it changed since this page was opened: look again
        setSettled(false);
      }
      return setError(json?.error || "Couldn’t delete. Please try again.");
    }
    router.replace(`/app/admin?deleted=${encodeURIComponent(json.name)}`);
    router.refresh();
  }

  const items = [
    ["ratings", counts.ratings],
    ["feedback messages, with any names and phone numbers", counts.feedback],
    ["scans and Google taps", counts.scans],
  ];

  return (
    <section className={`${card} space-y-4 ring-2 ring-red-200`}>
      <div>
        <h2 className="font-semibold text-red-700">Danger zone: delete this shop</h2>
        <p className="mt-1 text-sm text-muted">
          Removes the shop and everything stored for it, for good. Use it when a shop leaves, or within 90 days of it closing, as
          our Privacy Policy promises.
        </p>
      </div>

      <div className="rounded-xl bg-stone-50 p-4 text-sm" data-testid="report-box">
        <p className="font-medium">1. Download the closing report first (needed to delete)</p>
        <p className="mt-1 text-xs text-muted">
          One file with the whole story of this shop: a summary in plain words, ratings by month, the star split, customer feedback, offers, Nearby Deals products and months, and the plan. It is the only copy once the shop is deleted.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={() => makeReport("xlsx")} disabled={Boolean(making)} className={btnSecondary} data-testid="report-xlsx">
            {making === "xlsx" ? "Making the report…" : "⬇ Excel report (all sheets)"}
          </button>
          <button type="button" onClick={() => makeReport("csv")} disabled={Boolean(making)} className={btnSecondary} data-testid="report-csv">
            {making === "csv" ? "Making the report…" : "⬇ CSV (one file)"}
          </button>
        </div>
        {made && (
          <p className="mt-2 text-xs font-medium text-emerald-800" role="status" data-testid="report-done">
            ✓ Report downloaded ({made === "xlsx" ? "Excel" : "CSV"}). It contains customer details: keep it private.
          </p>
        )}
        {reportError && (
          <div className="mt-2 space-y-1" role="alert">
            <p className="text-xs text-red-700">{reportError}</p>
            <label className="flex items-start gap-2 text-xs text-stone-700">
              <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} className="mt-0.5" data-testid="report-skip" />
              <span>The report won’t open. I understand that deleting without it loses the data for good.</span>
            </label>
          </div>
        )}
        <details className="mt-3 text-xs text-muted">
          <summary className="cursor-pointer">Other copies (CSV)</summary>
          <div className="mt-2 flex flex-wrap gap-2">
            <a href={`/api/admin/shops/${shop.id}/export?what=feedback`} className={btnSecondary} download>
              ⬇ Feedback ({fmtNum(counts.feedback)})
            </a>
            <a href={`/api/admin/shops/${shop.id}/export?what=figures`} className={btnSecondary} download>
              ⬇ Monthly figures
            </a>
          </div>
        </details>
      </div>

      {money && (money.boosts.length > 0 || money.missed.length > 0 || money.fee || money.bills.length > 0) && (
        <div className="space-y-2 rounded-xl bg-amber-50 p-4 text-sm text-amber-950 ring-1 ring-amber-200" data-testid="closing-money">
          <p className="font-medium">Money to settle with this shop</p>
          <ul className="list-disc space-y-1 pl-5">
            {money.boosts.map((b) => (
              <li key={b.id}>
                {TYPE_NAMES[b.type]} boost, {fmtDay(b.startsOn)} to {fmtDay(b.endsOn)}: {b.price > 0 ? <>paid {fmtRs(b.price * 100)}, used {b.back.used} of {b.back.days} day{b.back.days === 1 ? "" : "s"}, <b>give back {fmtRs(b.back.amount * 100)}</b></> : "free, nothing to give back"}. It stops when you delete the shop.
              </li>
            ))}
            {money.missed.map((b) => (
              <li key={b.id}>
                {TYPE_NAMES[b.type]} boost, {fmtDay(b.startsOn)} to {fmtDay(b.endsOn)}, is over, but customers could not see it on {b.back.lost} of its {b.back.days} days. Those days are worth {fmtRs(b.back.lostAmount * 100)}: give it back if you agree.
              </li>
            ))}
            {money.fee && (
              <li>
                Fixed monthly price {fmtRs(money.fee.amount * 100)}: {money.fee.due ? <>due {fmtDay(money.fee.due)}{money.fee.state === "late" && <b>, {-money.fee.days} day{money.fee.days === -1 ? "" : "s"} late</b>}</> : "no due date set"}.
                {money.fee.money?.settled ? " Its money is settled." : money.fee.money?.state === "owes" ? ` It owes ${fmtRs(money.fee.money.rupees * 100)} for ${money.fee.money.days} day${money.fee.money.days === 1 ? "" : "s"} it was shown.` : money.fee.money?.state === "left" ? ` Unused days: ${money.fee.money.days}, worth ${fmtRs(money.fee.money.rupees * 100)} if they were paid for.` : ""}
              </li>
            )}
            {money.bills.map((b) => (
              <li key={b.month}>
                Products, {b.open ? "this month so far" : b.month}: {fmtRs(b.paise)} (the app doesn’t know if it was paid).
              </li>
            ))}
          </ul>
          {money.refund > 0 && (
            <label className="flex items-start gap-2 font-medium">
              <input type="checkbox" checked={settled} onChange={(e) => setSettled(e.target.checked)} className="mt-1" data-testid="refund-seen" />
              <span>I have noted that {fmtRs(money.refund * 100)} goes back to the shop. The app moves no money.</span>
            </label>
          )}
        </div>
      )}

      <form onSubmit={remove} className="space-y-3 rounded-xl bg-red-50 p-4 text-sm ring-1 ring-red-200">
        <p className="font-medium">2. Delete{!ready && <span className="ml-2 text-xs font-normal text-red-700">({made || skip ? "confirm the money back first" : "download the report first"})</span>}</p>
        <ul className="list-disc space-y-0.5 pl-5 text-stone-700">
          <li>
            the shop <b>{shop.name}</b> and its rating page (QR posters will show “not found”)
          </li>
          {items.map(([label, n]) => (
            <li key={label}>
              {fmtNum(n)} {label}
            </li>
          ))}
          <li>all its daily, monthly and all-time figures</li>
          <li>its boosts, banners and product bills; only their days and amounts stay in your totals, without the shop’s name</li>
          <li>{shop.owner ? `the owner’s login (${shop.owner.email})` : "no owner login to remove"}</li>
        </ul>
        <label className="block">
          <span className="font-medium text-red-800">
            This cannot be undone. Type <span className="rounded bg-white px-1.5 py-0.5 font-mono">{shop.slug}</span> to confirm:
          </span>
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder={shop.slug}
            disabled={!ready}
            className="mt-2 w-full max-w-sm rounded-lg border border-red-300 bg-white px-3 py-2 font-mono text-sm outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
          />
        </label>
        {error && (
          <p className="text-red-700" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={!matches || busy || !ready}
          className="inline-flex items-center justify-center rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-40"
        >
          {busy ? "Deleting…" : "Delete shop and all its data"}
        </button>
      </form>
    </section>
  );
}
