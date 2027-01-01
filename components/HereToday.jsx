"use client";

import { useEffect, useRef, useState } from "react";
import LkIcon from "@/components/look/LkIcon";
import { btnPrimary, btnSecondary, card, inputClass } from "@/components/ui";
import { fmtClock, istClock } from "@/lib/dealsHours";
import { findPlace, ROUGH_M } from "@/lib/placeCore";
import { hereToday } from "@/lib/todayCore";

const fill = (text, vars) => Object.entries(vars).reduce((t, [k, v]) => t.replaceAll(`{${k}}`, v), text);
const two = (n) => String(n).padStart(2, "0");
const clockOf = (at, lang) => {
  const m = istClock(new Date(at)).t;
  return fmtClock(`${two(Math.floor(m / 60))}:${two(m % 60)}`, lang);
};

// How the two looks dress the same card.
const OLD = { box: `${card} space-y-3`, title: "text-lg font-bold", hint: "text-sm text-muted", go: "w-full rounded-2xl bg-emerald-700 py-3.5 text-base font-bold text-white disabled:opacity-60", again: `${btnSecondary} w-full`, seen: "rounded-xl bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-900", bad: "rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800", ask: "space-y-3 rounded-2xl bg-amber-50 p-3 ring-1 ring-amber-300", askTitle: "text-sm font-bold text-amber-950", label: "block text-sm font-medium", input: `${inputClass} mt-1`, save: btnPrimary };
const NEW = { box: "lk-card lk-pad space-y-3", title: "lk-h2", hint: "lk-small", go: "lk-btn lk-go lk-big lk-wide", again: "lk-btn lk-wide", seen: "lk-note lk-note-ok font-bold", bad: "lk-note lk-note-bad", ask: "lk-note space-y-3", askTitle: "font-bold", label: "lk-field", input: "", save: "lk-btn lk-go lk-wide" };

/**
 * "I am here today" (lari wala only, while the admin has it on): one tap when the owner arrives. The GPS is read for some seconds, the pin moves
 * there, and customers see when that was for the rest of the day. At a new place the area name and the address are shown to be checked, until the owner has answered
 * (`loc.areaCheck`, kept with the place, so a lost answer or a closed page does not lose the question).
 * `loc`: the saved place; `put(url, body)` resolves to { json } or { error: text }; `onPlace(place)`: the place that is saved now.
 */
export default function HereToday({ w, lang, loc, landmark = "", look = false, put, onPlace }) {
  const s = look ? NEW : OLD;
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(null);
  const [typed, setTyped] = useState(null); // { area, address } as typed, while the owner is asked whether they still fit
  const ask = loc.areaCheck ? typed || { area: loc.area, address: loc.address || "" } : null;
  const [saving, setSaving] = useState(false);
  const stop = useRef(null);
  useEffect(() => () => stop.current?.(), []); // the page is left: a late answer must not move the shop

  async function save(r) {
    const { json, error } = await put("/api/dashboard/deals/here", { lat: r.lat, lng: r.lng });
    setBusy(false);
    if (error) return setBad(error);
    onPlace(json.location);
  }
  function here() {
    setBad(null);
    if (!navigator.geolocation) return setBad(w.dlNoGeo);
    setBusy(true);
    stop.current?.();
    stop.current = findPlace(navigator.geolocation, {
      goodM: 8,
      waitMs: 12_000,
      onDone: (r) => {
        // A rough reading would send customers to the wrong street: the place saved before is better than that.
        if (Number.isFinite(r.acc) && r.acc > ROUGH_M) {
          setBusy(false);
          return setBad(fill(w.dlRough, { m: Math.ceil(r.acc / 50) * 50 }));
        }
        save(r);
      },
      onFail: (code) => {
        setBusy(false);
        setBad(code === 1 ? w.dlBlocked : w.dlFail);
      },
    });
  }
  const same = ask && ask.area.trim() === loc.area && ask.address.trim() === (loc.address || "");
  async function saveArea(e) {
    e.preventDefault();
    setSaving(true);
    setBad(null);
    const { json, error } = await put("/api/dashboard/deals/location", { lat: loc.lat, lng: loc.lng, ...ask });
    setSaving(false);
    if (error) return setBad(error);
    onPlace(json.location);
    setTyped(null);
  }

  const done = hereToday(loc.hereAt);
  return (
    <section className={s.box} data-testid="here-card" aria-label={w.dlHere}>
      {done ? (
        <p role="status" suppressHydrationWarning className={s.seen} data-testid="here-done">✓ {fill(w.dlHereSees, { t: clockOf(loc.hereAt, lang) })}</p>
      ) : (
        <div>
          <h2 className={s.title}>{w.dlHereTitle}</h2>
          <p className={s.hint}>{w.dlHereHint}</p>
        </div>
      )}
      <button type="button" onClick={here} disabled={busy || saving} className={done ? s.again : s.go} data-testid="here-btn">
        {look ? <LkIcon name="pin" /> : "📍 "}{busy ? w.dlFinding : done ? w.dlHereAgain : w.dlHere}
      </button>
      {bad && <p role="alert" className={s.bad} data-testid="here-error">{bad}</p>}
      {ask && (
        <form onSubmit={saveArea} className={s.ask} data-testid="here-area">
          <p className={s.askTitle}>{w.dlHereMoved}</p>
          <label className={s.label}>{w.dlArea}<input className={s.input} value={ask.area} onChange={(e) => setTyped({ ...ask, area: e.target.value })} maxLength={60} placeholder={w.dlAreaEx} /></label>
          <label className={s.label}>{w.dlAddress}<input className={s.input} value={ask.address} onChange={(e) => setTyped({ ...ask, address: e.target.value })} maxLength={160} placeholder={w.dlAddressEx} /></label>
          {landmark && <p className={s.hint}>{fill(w.dlHereLm, { x: landmark })}</p>}
          <button disabled={saving || busy} className={s.save} data-testid="here-area-save">{saving ? w.dlSaving : same ? w.dlHereRight : w.dlUpSave}</button>
        </form>
      )}
    </section>
  );
}
