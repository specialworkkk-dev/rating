"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useFromServer } from "./useFromServer";
import { PACKS, SHOP_PAGE_DEFAULT_PRICE, WHEEL_DEFAULT_PRICE } from "@/lib/addons";
import { formatINR } from "@/lib/pricing";
import { btnSecondary, card } from "./ui";

function Switch({ on, busy, label, onClick }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={busy}
      onClick={onClick}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${on ? "bg-emerald-600" : "bg-stone-300"}`}
    >
      <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-6" : "translate-x-1"}`} />
    </button>
  );
}

function PriceField({ label, value, onChange, disabled }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-muted">{label}</span>
      <span className="mt-1 flex items-center rounded-lg border border-stone-300 bg-white">
        <span className="pl-3 text-sm text-muted">₹</span>
        <input type="number" min={0} max={1000000} step={1} inputMode="numeric" disabled={disabled} value={value} onChange={(e) => onChange(e.target.value)} className="w-20 bg-transparent px-2 py-2 text-sm outline-none" />
        <span className="pr-3 text-sm text-muted">/ month</span>
      </span>
    </label>
  );
}

/**
 * Admin: the extra premium add-ons for one shop (Shop page, Spin & Win, template packs).
 * Every one is off until switched on here, and each adds its own monthly price.
 */
export default function AddonsPanel({ shop }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shopPagePrice, setShopPagePrice] = useState(String(shop.shopPagePrice));
  const [wheelPrice, setWheelPrice] = useState(String(shop.wheelPrice));
  const [packsPrice, setPacksPrice] = useState(shop.packsPrice == null ? "" : String(shop.packsPrice));
  useFromServer([shop.shopPagePrice, shop.wheelPrice, shop.packsPrice], () => {
    setShopPagePrice(String(shop.shopPagePrice));
    setWheelPrice(String(shop.wheelPrice));
    setPacksPrice(shop.packsPrice == null ? "" : String(shop.packsPrice));
  });
  const packListPrice = shop.packs.reduce((a, id) => a + (PACKS.find((p) => p.id === id)?.price || 0), 0);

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
    if (!res?.ok) return setError(json?.error || "Couldn’t update");
    setShopPagePrice(String(json.shop.shopPagePrice));
    setWheelPrice(String(json.shop.wheelPrice));
    setPacksPrice(json.shop.packsPrice == null ? "" : String(json.shop.packsPrice));
    router.refresh();
  }

  const row = (on) => `space-y-3 rounded-xl p-4 ring-1 ${on ? "bg-amber-50 ring-amber-200" : "bg-stone-50 ring-stone-200"}`;

  return (
    <section className={`${card} space-y-4`}>
      <div>
        <h2 className="font-semibold">✨ Premium add-ons</h2>
        <p className="text-sm text-muted">All are off until you switch them on. Each adds its own monthly price to this shop’s total.</p>
      </div>

      <div className={row(shop.shopPageEnabled)}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">🏪 Shop page (menu + mini website)</p>
            <p className="text-xs text-muted">
              {shop.shopPageEnabled
                ? "On: the owner can build a digital menu and a shareable shop page (hours, map, offers) with a table QR."
                : "Off: the owner doesn’t see it."}
            </p>
          </div>
          <Switch on={shop.shopPageEnabled} busy={busy} label="Shop page" onClick={() => patch({ shopPageEnabled: !shop.shopPageEnabled })} />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            patch({ shopPagePrice: Number(shopPagePrice) });
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <PriceField label={`Price (usually ${formatINR(SHOP_PAGE_DEFAULT_PRICE)})`} value={shopPagePrice} onChange={setShopPagePrice} />
          <button type="submit" disabled={busy || shopPagePrice.trim() === "" || shopPagePrice === String(shop.shopPagePrice)} className={btnSecondary}>
            Save
          </button>
        </form>
      </div>

      <div className={row(shop.wheelEnabled)}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">🎡 Spin &amp; Win</p>
            <p className="text-xs text-muted">
              {shop.wheelEnabled
                ? "On: the owner can add a prize wheel to an offer (their choice, offer by offer). Needs Offers to be on."
                : "Off: the owner doesn’t see it."}
            </p>
          </div>
          <Switch on={shop.wheelEnabled} busy={busy} label="Spin and Win" onClick={() => patch({ wheelEnabled: !shop.wheelEnabled })} />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            patch({ wheelPrice: Number(wheelPrice) });
          }}
          className="flex flex-wrap items-end gap-3"
        >
          <PriceField label={`Price (usually ${formatINR(WHEEL_DEFAULT_PRICE)})`} value={wheelPrice} onChange={setWheelPrice} />
          <button type="submit" disabled={busy || wheelPrice.trim() === "" || wheelPrice === String(shop.wheelPrice)} className={btnSecondary}>
            Save
          </button>
        </form>
      </div>

      <div className={row(shop.packs.length > 0)}>
        <div className="min-w-0">
          <p className="text-sm font-semibold">🎨 Template packs</p>
          <p className="text-xs text-muted">Extra banner templates. The standard templates, including the Indian designs, stay free for everyone.</p>
        </div>
        <div className="space-y-2">
          {PACKS.map((p) => {
            const has = shop.packs.includes(p.id);
            return (
              <div key={p.id} className="flex items-start gap-3 rounded-lg bg-white/70 p-3 ring-1 ring-black/5">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {p.label} <span className="text-xs font-normal text-muted">· list price {formatINR(p.price)}/month</span>
                  </p>
                  <p className="text-xs text-muted">{p.blurb}</p>
                </div>
                <Switch
                  on={has}
                  busy={busy}
                  label={`${p.label} pack`}
                  onClick={() => patch({ packs: has ? shop.packs.filter((x) => x !== p.id) : [...shop.packs, p.id] })}
                />
              </div>
            );
          })}
        </div>
        {shop.packs.length > 0 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              patch({ packsPrice: packsPrice === "" ? null : Number(packsPrice) });
            }}
            className="flex flex-wrap items-end gap-3"
          >
            <PriceField label={`Packs total (list: ${formatINR(packListPrice)}; empty = list price)`} value={packsPrice} onChange={setPacksPrice} />
            <button type="submit" disabled={busy || packsPrice === (shop.packsPrice == null ? "" : String(shop.packsPrice))} className={btnSecondary}>
              Save
            </button>
          </form>
        )}
      </div>

      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
