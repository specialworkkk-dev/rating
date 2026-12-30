"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BRAND } from "@/lib/brand";
import { formatINR } from "@/lib/pricing";
import { istToday } from "@/lib/dealsCore";
import StatusBadge from "./StatusBadge";
import { useFromServer } from "./useFromServer";
import { btnPrimary, btnSecondary, card, fmtDate, smallInputClass as input } from "./ui";

const toInputDate = (iso) => (iso ? istToday(new Date(iso)) : ""); // the day in India

export default function BillingPanel({ shop }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [selKey, setSelKey] = useState(0);
  const [trialEndsAt, setTrialEndsAt] = useState(toInputDate(shop.trialEndsAt));
  const [paidUntil, setPaidUntil] = useState(toInputDate(shop.paidUntil));
  const [price, setPrice] = useState(String(shop.monthlyPrice));
  const priceChanged = price !== String(shop.monthlyPrice);
  const [offersPrice, setOffersPrice] = useState(String(shop.offersPrice));
  const [offersLimit, setOffersLimit] = useState(String(shop.offersMonthlyLimit));
  const offersChanged = offersPrice !== String(shop.offersPrice) || offersLimit !== String(shop.offersMonthlyLimit);
  useFromServer([shop.trialEndsAt, shop.paidUntil, shop.monthlyPrice, shop.offersPrice, shop.offersMonthlyLimit], () => {
    setTrialEndsAt(toInputDate(shop.trialEndsAt));
    setPaidUntil(toInputDate(shop.paidUntil));
    setPrice(String(shop.monthlyPrice));
    setOffersPrice(String(shop.offersPrice));
    setOffersLimit(String(shop.offersMonthlyLimit));
  });
  const markPaid = (months) => patch({ action: "extendPaid", months, seen: shop.paidUntil });

  async function patch(body) {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/admin/shops/${shop.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) {
      if (!res || res.status === 409) router.refresh(); // changed by someone else, or the answer was lost: show what is saved
      setSelKey((k) => k + 1); // put the dropdown back to the real value
      return setError(json?.error || "Couldn’t update");
    }
    setTrialEndsAt(toInputDate(json.shop.trialEndsAt));
    setPaidUntil(toInputDate(json.shop.paidUntil));
    setPrice(String(json.shop.monthlyPrice));
    setOffersPrice(String(json.shop.offersPrice));
    setOffersLimit(String(json.shop.offersMonthlyLimit));
    router.refresh();
  }

  return (
    <section className={`${card} space-y-4`}>
      <div className="flex items-center gap-2">
        <h2 className="font-semibold">Plan &amp; payment</h2>
        <StatusBadge shop={shop} />
      </div>
      <p className="text-sm text-muted">
        {shop.status === "trial" && `Free trial until ${fmtDate(shop.trialEndsAt)}.`}
        {shop.status === "active" &&
          (shop.paidUntil ? `Paid until ${fmtDate(shop.paidUntil)}.` : "Paid, with no end date.")}
        {shop.status === "paused" && "Paused: the rating page shows “service paused”."}{" "}
        The rating page pauses automatically when the trial or paid period ends.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          patch({ monthlyPrice: Number(price) });
        }}
        className="flex flex-wrap items-end gap-3 rounded-xl bg-stone-50 p-4"
      >
        <label className="block">
          <span className="text-xs font-medium text-muted">Monthly price for this shop</span>
          <span className="mt-1 flex items-center rounded-lg border border-stone-300 bg-white focus-within:border-brand-500">
            <span className="pl-3 text-sm text-muted">₹</span>
            <input
              type="number"
              min={0}
              max={1000000}
              step={1}
              inputMode="numeric"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className="w-28 bg-transparent px-2 py-2 text-sm tabular-nums outline-none"
            />
            <span className="pr-3 text-sm text-muted">/ month</span>
          </span>
        </label>
        <button type="submit" disabled={busy || !priceChanged || price.trim() === ""} className={btnSecondary}>
          Save price
        </button>
        <p className="w-full text-xs text-muted">
          Set any amount you agreed with this shop. Use 0 for a free shop. It only counts towards
          revenue while the shop is paid.
        </p>
      </form>

      {/* Offers (premium): its own price, added to the plan price. */}
      <div className={`space-y-3 rounded-xl p-4 ring-1 ${shop.offersEnabled ? "bg-amber-50 ring-amber-200" : "bg-stone-50 ring-stone-200"}`}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">⭐ Offers (premium)</p>
            <p className="text-xs text-muted">
              {shop.offersEnabled
                ? "On: customers can follow this shop, and the owner can send offers to their phones."
                : "Off: the owner sees Offers as a premium feature they can ask you for."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={shop.offersEnabled}
            aria-label="Offers (premium)"
            disabled={busy}
            onClick={() => patch({ offersEnabled: !shop.offersEnabled })}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${shop.offersEnabled ? "bg-emerald-600" : "bg-stone-300"}`}
          >
            <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${shop.offersEnabled ? "translate-x-6" : "translate-x-1"}`} />
          </button>
        </div>
        <div className="flex items-start gap-3 border-t border-black/5 pt-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Remove “Made with {BRAND.name}” from banners</p>
            <p className="text-xs text-muted">
              {shop.hideBannerBrand
                ? `On: the owner’s offer banners carry no “Made with ${BRAND.name}” line.`
                : "Off: a small “Made with” line shows at the bottom of the owner’s banners."}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(shop.hideBannerBrand)}
            aria-label="Remove the Made with line from banners"
            disabled={busy}
            onClick={() => patch({ hideBannerBrand: !shop.hideBannerBrand })}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${shop.hideBannerBrand ? "bg-emerald-600" : "bg-stone-300"}`}
          >
            <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${shop.hideBannerBrand ? "translate-x-6" : "translate-x-1"}`} />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            patch({ offersPrice: Number(offersPrice), offersMonthlyLimit: Number(offersLimit) });
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <label className="block">
            <span className="text-xs font-medium text-muted">Offers price</span>
            <span className="mt-1 flex items-center rounded-lg border border-stone-300 bg-white">
              <span className="pl-3 text-sm text-muted">₹</span>
              <input type="number" min={0} max={1000000} step={1} inputMode="numeric" required value={offersPrice} onChange={(e) => setOffersPrice(e.target.value)} className="w-20 bg-transparent px-2 py-2 text-sm tabular-nums outline-none" />
              <span className="pr-3 text-sm text-muted">/ month</span>
            </span>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted">Offers per month</span>
            <input type="number" min={1} max={100} step={1} inputMode="numeric" required value={offersLimit} onChange={(e) => setOffersLimit(e.target.value)} className="mt-1 block w-24 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm tabular-nums outline-none focus:border-brand-500" />
          </label>
          <button type="submit" disabled={busy || !offersChanged || offersPrice.trim() === "" || offersLimit.trim() === ""} className={btnSecondary}>
            Save
          </button>
        </form>
        <p className="text-xs text-muted">
          Total for this shop:{" "}
          {shop.discountPct > 0 ? (
            <>
              <s className="text-muted">{formatINR(shop.monthlyPrice)}</s>{" "}
              <b className="text-ink">{formatINR(shop.discountedMonthlyPrice)}</b>{" "}
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">RBT holder −{shop.discountPct}%</span>
            </>
          ) : (
            <b className="text-ink">{formatINR(shop.monthlyPrice)}</b>
          )}
          {shop.offersEnabled ? (
            <>
              {" "}+ Offers <b className="text-ink">{formatINR(shop.offersPrice)}</b>
            </>
          ) : (
            " (Offers off)"
          )}
          {shop.totalPrice - shop.discountedMonthlyPrice - (shop.offersEnabled ? shop.offersPrice : 0) > 0 && (
            <>
              {" "}+ Add-ons{" "}
              <b className="text-ink">{formatINR(shop.totalPrice - shop.discountedMonthlyPrice - (shop.offersEnabled ? shop.offersPrice : 0))}</b>
            </>
          )}{" "}
          = <b className="text-ink">{formatINR(shop.totalPrice)}/month</b>
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || priceChanged} onClick={() => markPaid(1)} className={btnPrimary}>
          Mark paid +1 month ({formatINR(shop.totalPrice)})
        </button>
        <button type="button" disabled={busy || priceChanged} onClick={() => markPaid(12)} className={btnSecondary}>
          +12 months ({formatINR(shop.totalPrice * 12)})
        </button>
        {shop.status === "paused" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              // Back to what it was. (A shop paid with no end date stays that way: it is not put on a trial.)
              const next = shop.pausedFrom === "active" || shop.paidUntil ? "active" : shop.pausedFrom === "trial" || shop.trialEndsAt ? "trial" : "active";
              const end = next === "active" ? shop.paidUntil : shop.trialEndsAt;
              // Resuming a shop whose dates are over would change nothing: it would still be off. Say what to do instead.
              if (end && new Date(end) <= new Date()) return setError(`The ${next === "active" ? "paid-until" : "trial"} date (${fmtDate(end)}) is over, so the shop would still be off. Use “Mark paid” or set a new date under “Edit dates manually”.`);
              patch({ status: next });
            }}
            className={btnSecondary}
          >
            Resume
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={() => patch({ status: "paused" })} className={btnSecondary}>
            Pause now
          </button>
        )}
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-stone-600">Edit dates manually</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-xs text-muted">Status</span>
            <select
              defaultValue={shop.status}
              key={`${shop.status}-${selKey}`}
              disabled={busy}
              onChange={(e) => patch({ status: e.target.value })}
              className={input}
            >
              <option value="trial">Trial</option>
              <option value="active">Paid</option>
              <option value="paused">Paused</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs text-muted">Trial ends</span>
            <input
              type="date"
              value={trialEndsAt}
              disabled={busy}
              onChange={(e) => setTrialEndsAt(e.target.value)}
              onBlur={() => trialEndsAt !== toInputDate(shop.trialEndsAt) && patch({ trialEndsAt: trialEndsAt || null })}
              className={input}
            />
          </label>
          <label className="block">
            <span className="text-xs text-muted">Paid until</span>
            <input
              type="date"
              value={paidUntil}
              disabled={busy}
              onChange={(e) => setPaidUntil(e.target.value)}
              onBlur={() => paidUntil !== toInputDate(shop.paidUntil) && patch({ paidUntil: paidUntil || null })}
              className={input}
            />
          </label>
        </div>
      </details>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </section>
  );
}
