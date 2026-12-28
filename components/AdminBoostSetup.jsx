"use client";

import { useEffect, useMemo, useState } from "react";
import { call, Note, Num } from "@/components/AdminBoostBits";
import { BOOST_TYPES, capKey, MAX_AREAS, MAX_DAYS, MAX_DURATIONS, priceKey, TYPE_NAMES } from "@/lib/boostCore";
import { btnPrimary, btnSecondary, card, smallInputClass } from "./ui";

const newId = () => `a${Math.random().toString(36).slice(2, 8)}`;
const STEPS = [
  { id: "what", short: "What", title: "What can shops buy?" },
  { id: "where", short: "Where", title: "Where will it be shown?" },
  { id: "length", short: "Length", title: "For how long?" },
  { id: "price", short: "Prices", title: "What does it cost?" },
  { id: "pay", short: "Payment", title: "How shops pay you" },
];

/** A length of time in days: typed freely, applied when the admin leaves the field (a number that isn't allowed goes back to what it was). */
function LengthInput({ value, commit, className, label }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return <input value={text} onChange={(e) => setText(e.target.value)} onBlur={() => commit(text) || setText(String(value))} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} inputMode="numeric" className={className} aria-label={label} />;
}

const Help = ({ children }) => <p className="text-sm text-stone-600">{children}</p>;

/**
 * Step 1 of the Boost page: what shops can buy, where, for how long, at what price, and how they pay. Five small steps, one saved settings object.
 * `saved` = the settings as they are now (what shops see); `onSaved(cfg)` tells the page after a save.
 */
export default function AdminBoostSetup({ saved, onSaved }) {
  const [cfg, setCfg] = useState(saved);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [perDay, setPerDay] = useState({ featured: "", banner: "" });
  const dirty = useMemo(() => JSON.stringify(cfg) !== JSON.stringify(saved), [cfg, saved]);

  const setCfgField = (k, v) => setCfg((c) => ({ ...c, [k]: v }));
  const setArea = (i, patch) => setCfg((c) => ({ ...c, areas: c.areas.map((a, j) => (j === i ? { ...a, ...patch } : a)) }));
  const addArea = () => cfg.areas.length < MAX_AREAS && setCfg((c) => ({ ...c, areas: [...c.areas, { id: newId(), label: "", km: "" }] }));
  const removeArea = (i) => setCfg((c) => ({ ...c, areas: c.areas.filter((_, j) => j !== i) }));
  const addDuration = () => cfg.durations.length < MAX_DURATIONS && setCfg((c) => ({ ...c, durations: [...c.durations, ""] }));
  const removeDuration = (i) => setCfg((c) => ({ ...c, durations: c.durations.filter((_, j) => j !== i) }));
  const setPrice = (k, v) => setCfg((c) => ({ ...c, prices: { ...c.prices, [k]: v } }));
  const setCap = (k, v) => setCfg((c) => ({ ...c, caps: { ...c.caps, [k]: v } }));
  const setPay = (k, v) => setCfg((c) => ({ ...c, pay: { ...c.pay, [k]: v } }));

  // A length is applied when the admin leaves the field (so the digits passing through while typing can't be mistaken for another column). Its prices move with it.
  function commitDuration(i, raw) {
    const v = String(raw).trim();
    const next = Number(v);
    if (!/^\d{1,3}$/.test(v) || next < 1 || next > MAX_DAYS || cfg.durations.some((d, j) => j !== i && Number(d) === next)) return false;
    setCfg((c) => {
      const old = Number(c.durations[i]);
      const prices = { ...c.prices };
      if (old !== next && !c.durations.some((d, j) => j !== i && Number(d) === old)) {
        for (const k of Object.keys(prices)) if (k.endsWith(`|${old}`)) { prices[`${k.slice(0, -String(old).length)}${next}`] = prices[k]; delete prices[k]; }
      }
      return { ...c, durations: c.durations.map((d, j) => (j === i ? next : d)), prices };
    });
    return true;
  }

  // "Quick fill": the same price for every day, filled into the boxes that are still empty (the admin can change any of them after).
  function quickFill(t) {
    const rate = Number(perDay[t]);
    if (!Number.isFinite(rate) || rate < 0) return;
    setCfg((c) => {
      const prices = { ...c.prices };
      for (const a of c.areas) for (const d of c.durations) {
        const n = Number(d);
        const k = priceKey(t, a.id, n);
        if (n >= 1 && (prices[k] === undefined || prices[k] === "")) prices[k] = String(Math.round(rate * n));
      }
      return { ...c, prices };
    });
  }

  async function save() {
    setBusy(true);
    setMsg(null);
    try {
      const j = await call("/api/admin/boost", "PUT", { cfg });
      setCfg(j.cfg);
      onSaved(j.cfg);
      setMsg({ ok: true, text: "Saved. Shops see the new offers straight away." });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  const priced = Object.values(cfg.prices).some((v) => v !== "" && v != null);
  const done = [BOOST_TYPES.some((t) => cfg.types[t]), cfg.areas.every((a) => a.label.trim()), cfg.durations.length > 0 && cfg.durations.every((d) => Number(d) >= 1), priced, Boolean(cfg.pay.upi.trim())];
  const key = STEPS[step].id;
  const activeTypes = BOOST_TYPES.filter((t) => cfg.types[t]);

  return (
    <section className={`${card} space-y-5`} data-testid="boost-settings">
      <div>
        <h2 className="text-lg font-semibold">Set up Boost</h2>
        <p className="text-sm text-stone-600">Five small steps. Everything shops can buy comes from here. You can come back and change it any time.</p>
      </div>

      <ol className="grid grid-cols-5 gap-1" data-testid="boost-setup-steps">
        {STEPS.map((s, i) => (
          <li key={s.id}>
            <button type="button" onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined} className={`flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2 text-center ${i === step ? "bg-sky-50 ring-2 ring-sky-600" : "hover:bg-stone-50"}`}>
              <Num n={i + 1} done={done[i] && i !== step} on={i === step} />
              <span className={`text-[11px] leading-tight sm:text-xs ${i === step ? "font-bold" : "text-stone-600"}`}>{s.short}</span>
            </button>
          </li>
        ))}
      </ol>

      <div className="space-y-4">
        <h3 className="text-xl font-bold">
          <span className="text-sky-700">Step {step + 1}.</span> {STEPS[step].title}
        </h3>

        {key === "what" && (
          <div className="space-y-3">
            <Help>Tick what shops are allowed to buy. You can switch one off any time.</Help>
            {BOOST_TYPES.map((t) => (
              <label key={t} className={`flex cursor-pointer items-start gap-3 rounded-2xl px-4 py-3 ring-2 ${cfg.types[t] ? "bg-sky-50 ring-sky-600" : "bg-white ring-stone-200"}`}>
                <input type="checkbox" checked={cfg.types[t]} onChange={(e) => setCfg((c) => ({ ...c, types: { ...c.types, [t]: e.target.checked } }))} className="mt-1 size-5" />
                <span>
                  <span className="block text-base font-bold">{t === "featured" ? "⭐" : "🖼"} {TYPE_NAMES[t]}</span>
                  <span className="block text-sm text-stone-700">{t === "featured" ? "The shop is shown first in the list, with a “Sponsored” tag." : "The shop’s own picture is shown on the home banner of the app."}</span>
                </span>
              </label>
            ))}
          </div>
        )}

        {key === "where" && (
          <div className="space-y-3">
            <Help>An area says how far from the shop customers will see the boost. “2 km” means customers within 2 km of the shop. Leave the km empty to show it to everyone in the app.</Help>
            {cfg.areas.map((a, i) => (
              <div key={a.id} className="space-y-2 rounded-2xl bg-stone-50 p-3 ring-1 ring-stone-200">
                <div className="flex flex-wrap items-end gap-2">
                  <label className="min-w-44 flex-1 text-xs font-medium">
                    Name the shop sees
                    <input value={a.label} onChange={(e) => setArea(i, { label: e.target.value })} maxLength={40} placeholder="e.g. Around my shop" className={`${smallInputClass} mt-0.5`} aria-label={`Area ${i + 1} name`} />
                  </label>
                  <label className="text-xs font-medium">
                    Distance (km)
                    <input value={a.km ?? ""} onChange={(e) => setArea(i, { km: e.target.value })} inputMode="decimal" placeholder="empty = all" className={`${smallInputClass} mt-0.5 !w-28`} aria-label={`Area ${i + 1} radius in km`} />
                  </label>
                  {cfg.areas.length > 1 && (
                    <button type="button" onClick={() => removeArea(i)} className="pb-2 text-sm text-red-700 underline" aria-label={`Remove area ${i + 1}`}>Remove</button>
                  )}
                </div>
                <p className="text-xs text-stone-600">Customers will see: {a.km === "" || a.km == null ? "everyone using the app" : `customers within ${a.km} km of the shop`}</p>
              </div>
            ))}
            {cfg.areas.length < MAX_AREAS && <button type="button" onClick={addArea} className={btnSecondary}>+ Add an area</button>}
          </div>
        )}

        {key === "length" && (
          <div className="space-y-3">
            <Help>Choose how many days a shop can book. For example 1, 7 and 30. Type a number and tap outside the box.</Help>
            <div className="flex flex-wrap items-center gap-2">
              {cfg.durations.map((d, i) => (
                <span key={i} className="inline-flex items-center gap-1 rounded-xl bg-stone-100 px-2 py-1.5 ring-1 ring-stone-200">
                  <LengthInput value={d} commit={(v) => commitDuration(i, v)} className={`${smallInputClass} !w-16`} label={`Length ${i + 1} in days`} />
                  <span className="text-sm">days</span>
                  {cfg.durations.length > 1 && <button type="button" onClick={() => removeDuration(i)} className="px-1 text-lg text-red-700" aria-label={`Remove length ${i + 1}`}>×</button>}
                </span>
              ))}
              {cfg.durations.length < MAX_DURATIONS && <button type="button" onClick={addDuration} className={btnSecondary}>+ Add</button>}
            </div>
          </div>
        )}

        {key === "price" && (
          <div className="space-y-5">
            <Help>Type the price in rupees for each choice. <b>Leave a box empty</b> if you don’t want to sell that choice. Type <b>0</b> to give it free.</Help>
            <Help><b>“Most shops showing at the same time”</b> is how many shops can run together in that place on the same days. When it is full, other shops must pick other days. Empty means no limit. There is no limit on how many shops you switch Boost on for. Customers see up to <b>5 featured shops</b> and <b>3 banners</b> at a time; if more are running, they take turns every 5 minutes, so everyone who paid gets shown.</Help>
            {!activeTypes.length && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Nothing is switched on. Go back to step 1 and tick what shops can buy.</p>}
            {activeTypes.map((t) => (
              <div key={t} className="space-y-3">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <h4 className="text-base font-bold">{t === "featured" ? "⭐" : "🖼"} {TYPE_NAMES[t]}</h4>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="text-xs font-medium">
                      Quick fill: ₹ per day
                      <input value={perDay[t]} onChange={(e) => setPerDay((p) => ({ ...p, [t]: e.target.value }))} inputMode="numeric" placeholder="e.g. 30" className={`${smallInputClass} mt-0.5 !w-24`} aria-label={`${TYPE_NAMES[t]} quick fill price per day`} />
                    </label>
                    <button type="button" onClick={() => quickFill(t)} disabled={perDay[t] === ""} className={btnSecondary}>Fill empty boxes</button>
                  </div>
                </div>
                {cfg.areas.map((a) => (
                  <div key={a.id} className="space-y-2 rounded-2xl bg-stone-50 p-3 ring-1 ring-stone-200">
                    <p className="text-sm font-semibold">{a.label || "(no name)"} <span className="font-normal text-stone-500">{a.km === "" || a.km == null ? "· everyone" : `· ${a.km} km`}</span></p>
                    <div className="flex flex-wrap gap-3">
                      {cfg.durations.map((d, i) => (
                        <label key={i} className="text-xs font-medium">
                          {d || "?"} day{Number(d) === 1 ? "" : "s"}
                          <span className="mt-0.5 flex items-center gap-1">
                            <span className="text-sm">₹</span>
                            <input value={cfg.prices[priceKey(t, a.id, Number(d))] ?? ""} onChange={(e) => setPrice(priceKey(t, a.id, Number(d)), e.target.value)} inputMode="numeric" className={`${smallInputClass} !w-24`} aria-label={`${TYPE_NAMES[t]} price, ${a.label}, ${d} days`} data-testid={`price-${t}-${a.id}-${d}`} />
                          </span>
                        </label>
                      ))}
                    </div>
                    <label className="flex flex-wrap items-center gap-2 text-xs font-medium">
                      Most shops showing at the same time:
                      <input value={cfg.caps[capKey(t, a.id)] ?? ""} onChange={(e) => setCap(capKey(t, a.id), e.target.value)} inputMode="numeric" placeholder="no limit" className={`${smallInputClass} !w-20`} aria-label={`${TYPE_NAMES[t]} most running together, ${a.label}`} />
                      <span className="font-normal text-stone-500">(empty = no limit)</span>
                    </label>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {key === "pay" && (
          <div className="space-y-4">
            <Help>Shops pay you by UPI. They see these details after you approve their request. Then you mark it paid, and the boost starts by itself.</Help>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium">
                Your UPI ID
                <input value={cfg.pay.upi} onChange={(e) => setPay("upi", e.target.value)} maxLength={60} placeholder="name@bank" className={`${smallInputClass} mt-1`} />
              </label>
              <label className="block text-sm font-medium">
                Name on the account
                <input value={cfg.pay.name} onChange={(e) => setPay("name", e.target.value)} maxLength={60} className={`${smallInputClass} mt-1`} />
              </label>
              <label className="block text-sm font-medium">
                Phone / WhatsApp (shops tell you after paying)
                <input value={cfg.phone} onChange={(e) => setCfgField("phone", e.target.value)} maxLength={30} className={`${smallInputClass} mt-1`} />
              </label>
              <label className="block text-sm font-medium">
                A line of help about paying (optional)
                <input value={cfg.pay.note} onChange={(e) => setPay("note", e.target.value)} maxLength={300} placeholder="e.g. Write your shop name in the note" className={`${smallInputClass} mt-1`} />
              </label>
            </div>
            <label className={`flex cursor-pointer items-start gap-3 rounded-2xl px-4 py-3 ring-2 ${cfg.approval ? "bg-sky-50 ring-sky-600" : "bg-white ring-stone-200"}`}>
              <input type="checkbox" checked={cfg.approval} onChange={(e) => setCfgField("approval", e.target.checked)} className="mt-1 size-5" />
              <span>
                <span className="block text-base font-bold">I check every request first (recommended)</span>
                <span className="block text-sm text-stone-700">On: the shop is told how to pay only after you approve (you also see the banner picture first). Off: they are told straight away.</span>
              </span>
            </label>
            <label className="block text-sm font-medium">
              Shops can book up to this many days ahead
              <input value={cfg.maxAheadDays} onChange={(e) => setCfgField("maxAheadDays", e.target.value)} inputMode="numeric" className={`${smallInputClass} mt-1 !w-24`} />
            </label>
            <label className="block text-sm font-medium">
              Rules shops can read (optional)
              <textarea value={cfg.terms} onChange={(e) => setCfgField("terms", e.target.value)} rows={4} maxLength={1500} placeholder="e.g. The boost starts after payment. No refund once it has started." className={`${smallInputClass} mt-1`} />
            </label>
          </div>
        )}
      </div>

      <Note msg={msg} testid="boost-setup-msg" />

      <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 pt-4">
        {step > 0 && (
          <button type="button" onClick={() => setStep(step - 1)} className={btnSecondary} data-testid="boost-setup-back">‹ Back</button>
        )}
        {step < STEPS.length - 1 && (
          <button type="button" onClick={() => setStep(step + 1)} className={btnSecondary} data-testid="boost-setup-next">Next ›</button>
        )}
        <span className="flex-1" />
        {dirty && <span className="text-xs font-semibold text-amber-800">● Not saved yet</span>}
        <button type="button" onClick={save} disabled={busy || !dirty} className={btnPrimary} data-testid="boost-save">
          {busy ? "Saving…" : dirty ? "Save settings" : "Saved ✓"}
        </button>
      </div>
    </section>
  );
}
