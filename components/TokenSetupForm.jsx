"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { fmtFull } from "@/lib/format";
import { btnPrimary, btnSecondary, card, smallInputClass } from "./ui";

const SOURCE = {
  admin: ["Set here", "bg-emerald-100 text-emerald-800"],
  env: ["From Vercel", "bg-sky-100 text-sky-800"],
  none: ["Not set", "bg-stone-100 text-stone-600"],
};
const short = (a) => (a && a.length > 14 ? `${a.slice(0, 8)}…${a.slice(-6)}` : a || "");
const str = (v) => (v == null ? "" : String(v));

/**
 * Admin → Token → Token settings. Public things only (addresses, dates, numbers).
 * A value typed here wins over the Vercel setting; empty means "use the Vercel setting".
 * The burn wallet's private key is never typed here.
 */
export default function TokenSetupForm({ cfg, sources, effective, defaultTiers, maxPct, networks, hasBurnKey, history, savedAt, savedBy, open }) {
  const router = useRouter();
  const [f, setF] = useState({
    network: str(cfg.network),
    rpc: str(cfg.rpc),
    token: str(cfg.token),
    vesting: str(cfg.vesting),
    liquidity: str(cfg.liquidity),
    pair: str(cfg.pair),
    reserve: str(cfg.reserve),
    startDay: str(cfg.startDay),
    perRating: str(cfg.perRating),
    maxPerDay: str(cfg.maxPerDay),
    perShopDaily: str(cfg.perShopDaily),
    holdMin: str(cfg.holdMin),
    holdRatio: str(cfg.holdRatio),
  });
  const [tiers, setTiers] = useState((cfg.tiers || []).map((t) => ({ min: str(t.min), pct: str(t.pct) })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null); // list of changes
  const [ask, setAsk] = useState(null); // { text, word }
  const [typed, setTyped] = useState("");
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));

  async function save(e, confirm) {
    e?.preventDefault();
    setBusy(true);
    setError("");
    setDone(null);
    const cfgBody = { ...f, tiers: tiers.filter((t) => t.min !== "" || t.pct !== "").map((t) => ({ min: t.min, pct: t.pct })) };
    const res = await fetch("/api/admin/token/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cfg: cfgBody, confirm }),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy(false);
    if (res?.status === 409 && json?.needConfirm) {
      setAsk({ text: json.error, word: json.needConfirm });
      return;
    }
    if (!res?.ok) {
      setAsk(null);
      return setError(json?.error || "Couldn’t save");
    }
    setAsk(null);
    setTyped("");
    setDone(json.changes || []);
    router.refresh();
  }

  const badge = (k) => {
    const [label, cls] = SOURCE[sources?.[k] || "none"];
    return <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${cls}`}>{label}</span>;
  };
  const hint = (k, example) => (sources?.[k] === "env" ? `Vercel: ${k === "network" || k === "rpc" || k === "startDay" || k === "perRating" || k === "maxPerDay" || k === "perShopDaily" || k === "holdMin" || k === "holdRatio" ? str(effective[k]) : short(effective[k])}` : example);

  const box = ({ k, label, example, type = "text", mono = true, note }) => (
    <div key={k}>
    <label className="block">
      <span className="text-xs font-medium">
        {label}
        {badge(k)}
      </span>
      <input
        className={`${smallInputClass} mt-1 ${mono ? "font-mono text-xs" : ""}`}
        type={type}
        value={f[k]}
        onChange={set(k)}
        placeholder={hint(k, example)}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
      />
      {note && <span className="text-xs text-muted">{note}</span>}
    </label>
    </div>
  );

  const effTiers = effective.tiers || defaultTiers;

  return (
    <details className={`${card} group`} open={open}>
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2">
        <h2 className="font-semibold">Token settings</h2>
        <span className="text-xs text-muted">network, addresses, burn numbers, owner discount levels</span>
        <span className="ml-auto text-sm text-brand-700 group-open:hidden">Open ▾</span>
      </summary>

      <form onSubmit={(e) => save(e)} className="mt-4 space-y-5">
        <p className="rounded-xl bg-stone-50 p-3 text-sm text-muted">
          Type a value here and it takes effect straight away, with no redeploy. A box left empty uses the Vercel setting of the same name, if there is one.
          Only public things are typed here. <b className="text-ink">The burn wallet’s private key is never typed here</b>: it stays in Vercel
          (<code>TOKEN_BURN_WALLET_KEY</code>).{" "}
          <span className={hasBurnKey ? "font-semibold text-emerald-700" : "font-semibold text-amber-800"}>
            {hasBurnKey ? "Burn wallet key: ✓ set in Vercel" : "Burn wallet key: not set in Vercel yet"}
          </span>
        </p>

        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm font-semibold">Network and contracts</legend>
          <label className="block">
            <span className="text-xs font-medium">
              Network
              {badge("network")}
            </span>
            <select className={`${smallInputClass} mt-1`} value={f.network} onChange={set("network")}>
              <option value="">{sources?.network === "env" ? `Use the Vercel setting (${effective.network})` : "Not chosen"}</option>
              {networks.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.real ? "⚠ " : ""}
                  {n.label}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted">Start on the BNB test network (fake money). Choose the real one only after your lawyer and CA say OK.</span>
          </label>
          {box({ k: "token", label: "Token contract address", example: "0x…  (printed by the deploy)" })}
          {box({ k: "vesting", label: "Team lock contract address", example: "0x…  (printed by the deploy)" })}
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm font-semibold">Wallets (public addresses only)</legend>
          {box({ k: "liquidity", label: "Liquidity wallet", example: "0x…" })}
          {box({ k: "reserve", label: "Burn reserve wallet (cold)", example: "0x…" })}
          {box({ k: "pair", label: "PancakeSwap pool address", example: "0x…  (after the pool is made)" })}
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm font-semibold">Daily burn</legend>
          <div className="grid gap-3 sm:grid-cols-3">
            {box({ k: "startDay", label: "First burn day", type: "date", mono: false, note: "After your last test burn" })}
            {box({ k: "perRating", label: "RBT burned per rating", type: "number", example: "10", mono: false })}
            {box({ k: "maxPerDay", label: "Most RBT burned in a day", type: "number", example: "100000", mono: false })}
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm font-semibold">Protection against fake ratings</legend>
          <p className="text-xs text-muted">
            A script can fake ratings, so these limits keep the burn honest. Nothing here changes what owners or customers see.
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {box({ k: "perShopDaily", label: "Ratings one shop earns burn for per day", type: "number", example: "300", mono: false, note: "Extra ratings are still saved" })}
            {box({ k: "holdMin", label: "Check a day first when it has at least", type: "number", example: "1000", mono: false, note: "ratings. 0 = never check" })}
            {box({ k: "holdRatio", label: "…and it is this many times the usual day", type: "number", example: "3", mono: false, note: "Such a day waits for your OK" })}
          </div>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="mb-1 text-sm font-semibold">
            Owner discount levels
            {badge("tiers")}
          </legend>
          <p className="text-xs text-muted">
            Owners who hold at least this much RBT get this % off the base plan. In use now: {effTiers.map((t) => `${t.min.toLocaleString("en-IN")} RBT → ${t.pct}%`).join(" · ")}.
            {tiers.length === 0 && !sources?.tiers ? " (the standard levels)" : ""}
          </p>
          {tiers.map((t, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2">
              <span className="text-sm">Hold at least</span>
              <input
                className={`${smallInputClass} w-32`}
                type="number"
                min="1"
                value={t.min}
                onChange={(e) => setTiers((p) => p.map((r, j) => (j === i ? { ...r, min: e.target.value } : r)))}
                aria-label={`Level ${i + 1}: RBT held`}
              />
              <span className="text-sm">RBT → </span>
              <input
                className={`${smallInputClass} w-20`}
                type="number"
                min="1"
                max={maxPct}
                value={t.pct}
                onChange={(e) => setTiers((p) => p.map((r, j) => (j === i ? { ...r, pct: e.target.value } : r)))}
                aria-label={`Level ${i + 1}: discount percent`}
              />
              <span className="text-sm">% off</span>
              <button type="button" className={btnSecondary} onClick={() => setTiers((p) => p.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            {tiers.length < 6 && (
              <button type="button" className={btnSecondary} onClick={() => setTiers((p) => [...p, { min: "", pct: "" }])}>
                + Add a level
              </button>
            )}
            {tiers.length > 0 && (
              <button type="button" className={btnSecondary} onClick={() => setTiers([])}>
                Use the standard levels
              </button>
            )}
          </div>
          <p className="text-xs text-muted">A bigger holding must give a bigger discount. The most allowed is {maxPct}%.</p>
        </fieldset>

        {box({ k: "rpc", label: "Node address (optional)", example: "https://…  (leave empty to use the public node)", note: "If your node address contains a secret key, keep it in Vercel (TOKEN_RPC_URL) instead of typing it here." })}

        {ask && (
          <div className="space-y-2 rounded-xl bg-red-50 p-3 text-sm text-red-900 ring-1 ring-red-200">
            <p>{ask.text}</p>
            <input className={smallInputClass} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={ask.word} aria-label={`Type ${ask.word} to confirm`} autoComplete="off" />
            <button type="button" className={btnPrimary} disabled={busy || typed.trim() !== ask.word} onClick={() => save(null, typed.trim())}>
              {busy ? "Saving…" : "Confirm and save"}
            </button>
          </div>
        )}
        {error && <p className="text-sm text-red-700">{error}</p>}
        {done && !error && (
          <div className="text-sm text-emerald-700">
            {done.length === 0 ? "Nothing changed." : "Saved."}
            {done.length > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {done.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        {!ask && (
          <button type="submit" disabled={busy} className={btnPrimary}>
            {busy ? "Saving…" : "Save token settings"}
          </button>
        )}
        {savedAt && (
          <p className="text-xs text-muted">
            Last saved {fmtFull(savedAt)}
            {savedBy ? ` by ${savedBy}` : ""}
          </p>
        )}

        {history.length > 0 && (
          <div>
            <h3 className="mb-1 text-sm font-semibold">Recent changes</h3>
            <ul className="space-y-1 text-xs text-muted">
              {history.map((h, i) => (
                <li key={i}>
                  <span className="text-ink">{fmtFull(h.at)}</span> · {h.by || "admin"}: {h.changes.join("; ")}
                </li>
              ))}
            </ul>
          </div>
        )}
      </form>
    </details>
  );
}
