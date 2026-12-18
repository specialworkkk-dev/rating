"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { fmtNum } from "@/lib/format";
import { formatINR } from "@/lib/pricing";
import { btnPrimary, btnSecondary, card, fmtDateTime } from "./ui";

const short = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : "");

async function call(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  const json = await res?.json().catch(() => ({}));
  if (!res?.ok) throw new Error(json?.error || "Something went wrong. Please try again.");
  return json;
}

/**
 * Owner dashboard: hold RBT, get a discount on the base plan.
 * Link a wallet by signing a free message (it proves the wallet is yours and
 * never moves funds or tokens). Only shown while the admin has the feature on.
 */
export default function OwnerWalletCard({ initial, symbol = "RBT" }) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [hasWallet, setHasWallet] = useState(null); // null until the browser is checked
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  useEffect(() => setHasWallet(typeof window !== "undefined" && Boolean(window.ethereum)), []);

  async function run(fn, okText) {
    setBusy(true);
    setMsg(null);
    try {
      const override = await fn(); // a step may return its own message (e.g. a warning) instead of the plain "done"
      if (override) setMsg(override);
      else if (okText) setMsg({ type: "ok", text: okText });
      router.refresh();
    } catch (err) {
      // 4001 = the owner closed the wallet pop-up: not an error worth shouting about.
      setMsg({ type: "error", text: err?.code === 4001 ? "You cancelled in your wallet. Nothing was changed." : err?.message || "Couldn’t do that" });
    } finally {
      setBusy(false);
    }
  }

  const link = () =>
    run(async () => {
      const eth = window.ethereum;
      const [address] = await eth.request({ method: "eth_requestAccounts" });
      if (!address) throw new Error("No wallet account was shared");
      const { message } = await call("/api/dashboard/wallet/challenge", "POST", { address });
      const signature = await eth.request({ method: "personal_sign", params: [message, address] });
      const next = await call("/api/dashboard/wallet", "POST", { address, signature });
      setState(next);
      return next.warning ? { type: "error", text: next.warning } : undefined;
    }, "✓ Wallet linked.");

  const check = () => run(async () => setState(await call("/api/dashboard/wallet", "PATCH")), "✓ Balance checked.");
  const unlink = () => {
    if (!window.confirm("Unlink this wallet? Your RBT discount stops right away.")) return;
    return run(async () => {
      await call("/api/dashboard/wallet", "DELETE");
      setState({ ...state, wallet: null, balance: null, discountPct: 0, checkedAt: null, price: state.listPrice, next: state.tiers[0] || null });
    });
  };

  const { tiers, wallet, balance, discountPct, listPrice, price, next } = state;

  return (
    <section className={`${card} space-y-3`}>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-semibold">🪙 {symbol} holder discount</h2>
        {discountPct > 0 && <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">{discountPct}% off active</span>}
      </div>
      <p className="text-sm text-muted">
        Optional. Hold {symbol} in your own wallet and get a discount on your monthly plan. Nothing is bought or sent: we only read your balance.
      </p>

      <ul className="grid gap-2 sm:grid-cols-2">
        {tiers.map((t) => (
          <li key={t.min} className={`rounded-xl p-3 text-sm ring-1 ${discountPct === t.pct ? "bg-emerald-50 ring-emerald-300" : "bg-stone-50 ring-stone-200"}`}>
            Hold <b>{fmtNum(t.min)} {symbol}</b> → <b>{t.pct}% off</b> <span className="text-muted">({formatINR(Math.round((listPrice * (100 - t.pct)) / 100))}/month)</span>
          </li>
        ))}
      </ul>

      {wallet ? (
        <div className="space-y-2 rounded-xl bg-stone-50 p-4 text-sm">
          <p>
            Wallet <span className="font-mono">{short(wallet)}</span> · holds <b>{balance == null ? "—" : fmtNum(Math.floor(balance))} {symbol}</b>
            {state.checkedAt && <span className="text-muted"> · checked {fmtDateTime(state.checkedAt)}</span>}
          </p>
          <p>
            Your plan: {discountPct > 0 ? (
              <>
                <s className="text-muted">{formatINR(listPrice)}</s> <b>{formatINR(price)}</b>/month
              </>
            ) : (
              <b>{formatINR(listPrice)}/month</b>
            )}
            {next && <span className="text-muted"> · hold {fmtNum(Math.max(0, Math.ceil(next.min - (balance || 0))))} more {symbol} for {next.pct}% off</span>}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" disabled={busy} onClick={check} className={btnSecondary}>
              {busy ? "Working…" : "Check my balance"}
            </button>
            <button type="button" disabled={busy} onClick={unlink} className={btnSecondary}>
              Unlink wallet
            </button>
          </div>
          <p className="text-xs text-muted">
            The discount follows your balance. We re-check once a day, so if your holding drops below a level, the discount drops with it.
          </p>
        </div>
      ) : hasWallet === false ? (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
          No wallet found in this browser. Open this page in a browser with MetaMask installed, or inside the MetaMask app’s browser on your phone.
        </p>
      ) : (
        <div className="space-y-2">
          <button type="button" disabled={busy || hasWallet === null} onClick={link} className={btnPrimary}>
            {busy ? "Waiting for your wallet…" : "Connect wallet"}
          </button>
          <p className="text-xs text-muted">
            Your wallet will ask you to <b>sign a short message</b>. It is free, and it only proves the wallet is yours. It cannot move your money or tokens. One wallet can be linked to one shop.
          </p>
        </div>
      )}

      {msg && <p className={`text-sm ${msg.type === "error" ? "text-red-600" : "text-emerald-700"}`}>{msg.text}</p>}
      <p className="text-xs text-muted">
        {symbol} is not an investment and no price is promised. The discount is a thank-you from us, not a refund or a reward for reviews, and it can be changed or ended with notice.
      </p>
    </section>
  );
}
