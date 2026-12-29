"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import ShopPicker from "@/components/ShopPicker";
import useShopSearch from "@/components/useShopSearch";
import { btnPrimary, btnSecondary, card, inputClass } from "@/components/ui";
import { FAR_MOVE_KM, planBuildingPin, readPoint } from "@/lib/buildingPin";

const km = (v) => (v == null ? "no pin yet" : v < 0.05 ? "no move" : v < 1 ? `${Math.round(v * 1000)} m` : `${v.toFixed(1)} km`);

/**
 * Give many shops in one building the same pin in one go. Pick the shops, paste one pin (or copy the pin of a shop that is already right),
 * look at how far each shop would move, then apply. Every shop keeps its own area, address and floor line. "Undo" puts the old pins back.
 * `shops`, `pins`: { rows, total }, the first shops for the list and for "copy the pin of a shop".
 */
export default function AdminSameBuilding({ shops, pins }) {
  const router = useRouter();
  const { q, setQ, rows: shown, total, loading, error, retry } = useShopSearch("building", shops);
  const [picked, setPicked] = useState(() => new Map()); // id -> the whole row: a ticked shop stays ticked (and is saved) when another word is searched
  const [pinned, setPinned] = useState(() => new Map()); // id -> the pin a shop has now, for those changed on this screen
  const [place, setPlace] = useState("");
  const [copied, setCopied] = useState(""); // the shop the pin was copied from
  const [fallbackArea, setFallbackArea] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [undo, setUndo] = useState(null);

  const locOf = (s) => (pinned.has(s.id) ? pinned.get(s.id) : s.loc);
  const chosen = useMemo(() => [...picked.values()].map((s) => (pinned.has(s.id) ? { ...s, loc: pinned.get(s.id) } : s)), [picked, pinned]);
  const point = place.trim() ? readPoint(place) : null;
  const plan = point && !point.error && chosen.length ? planBuildingPin(chosen.map((s) => ({ id: s.id, name: s.name, loc: s.loc })), point, fallbackArea.trim()) : null;

  const toggle = (s) => setPicked((p) => { const n = new Map(p); n.has(s.id) ? n.delete(s.id) : n.set(s.id, s); return n; });
  const allShown = shown.length > 0 && shown.every((s) => picked.has(s.id));
  const toggleShown = () => setPicked((p) => { const n = new Map(p); for (const s of shown) allShown ? n.delete(s.id) : n.set(s.id, s); return n; });
  const nowPinned = (list) => setPinned((p) => { const n = new Map(p); for (const e of list) n.set(e.id, e.loc); return n; });

  async function send(payload, ok) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/deals/building", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      return json;
    } catch (e) {
      setMsg({ ok: false, text: e.message });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    const json = await send({ ids: chosen.map((s) => s.id), place, area: fallbackArea });
    if (!json) return;
    // Keep what each shop had BEFORE the first change, so one Undo goes all the way back even after a second Apply.
    setUndo((old) => { const m = new Map((old || []).map((e) => [e.id, e])); for (const e of json.before) if (!m.has(e.id)) m.set(e.id, e); return [...m.values()]; });
    nowPinned(json.after); // the next preview measures from the new pins
    router.refresh();
    setMsg({ ok: true, text: `Done: ${json.updated} shop${json.updated === 1 ? "" : "s"} now stand on one pin.${json.skipped?.length ? ` ${json.skipped.length} skipped (no area yet).` : ""}` });
  }
  async function undoIt() {
    let done = 0;
    for (let i = 0; i < undo.length; i += 100) { // the server takes up to 100 shops at a time
      const json = await send({ restore: undo.slice(i, i + 100) });
      if (!json) return; // the ones not yet restored stay in the Undo list
      done += json.updated;
      nowPinned(undo.slice(i, i + 100));
      setUndo((old) => old.filter((e) => !undo.slice(i, i + 100).some((x) => x.id === e.id)));
    }
    router.refresh();
    setUndo(null);
    setMsg({ ok: true, text: `Undone: ${done} shop${done === 1 ? "" : "s"} back on their earlier pin.` });
  }

  return (
    <div className="space-y-4">
      <section className={`${card} space-y-3`}>
        <h2 className="font-semibold">1. Tick the shops in the building</h2>
        <div className="flex flex-wrap items-center gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by shop or area" aria-label="Search shops" maxLength={80} className={`${inputClass} !w-64`} data-testid="sb-search" />
          <button type="button" onClick={toggleShown} disabled={loading || shown.length === 0} className={`${btnSecondary} !py-2 !text-sm`}>{allShown ? "Untick" : "Tick"} all shown ({shown.length})</button>
          <span className="text-sm text-muted" data-testid="sb-count">{picked.size} ticked</span>
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error} <button type="button" onClick={retry} className="font-semibold underline">Try again</button></p>}
        <ul className={`max-h-72 divide-y divide-stone-100 overflow-y-auto rounded-xl ring-1 ring-stone-200 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
          {shown.map((s) => (
            <li key={s.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-stone-50">
                <input type="checkbox" checked={picked.has(s.id)} onChange={() => toggle(s)} className="size-4" data-testid="sb-shop" />
                <span className="min-w-0 flex-1 truncate font-medium">{s.name}</span>
                <span className="shrink-0 text-xs text-muted">{locOf(s)?.area || s.area || "no area"}{locOf(s) ? "" : " · no pin"}</span>
              </label>
            </li>
          ))}
          {shown.length === 0 && !error && <li className="px-3 py-4 text-sm text-muted">{loading ? "Searching…" : "No shops match."}</li>}
        </ul>
        {total > shown.length && !loading && <p className="text-xs text-muted" data-testid="sb-cap-note">Showing {shown.length} of {total.toLocaleString("en-IN")}: type a shop name or area to narrow the list.</p>}
      </section>

      <section className={`${card} space-y-3`}>
        <h2 className="font-semibold">2. Give them one pin</h2>
        <label className="block text-sm font-medium">Google Maps link or “lat, lng”
          <input value={place} onChange={(e) => { setPlace(e.target.value); setCopied(""); }} className={`${inputClass} mt-1`} placeholder="https://www.google.com/maps/…@23.03,72.52,17z   or   23.0300, 72.5200" data-testid="sb-place" />
        </label>
        <ShopPicker screen="pin" first={pins} label="…or copy the pin of a shop that is already right" none="No shop has a pin yet" onPick={(s) => { const l = locOf(s); if (l) { setPlace(`${l.lat}, ${l.lng}`); setCopied(s.name); } }} testid="sb-copy" />
        {copied && <p role="status" className="text-sm text-stone-600">Using the pin of <b>{copied}</b>.</p>}
        <label className="block text-sm font-medium">Area for shops that have none <span className="font-normal text-muted">(only needed if a ticked shop has no area yet)</span>
          <input value={fallbackArea} onChange={(e) => setFallbackArea(e.target.value)} className={`${inputClass} mt-1 !w-72 max-w-full`} maxLength={60} placeholder="Satellite, Ahmedabad" />
        </label>
        {point?.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{point.error}</p>}
      </section>

      {plan && (
        <section className={`${card} space-y-3`} data-testid="sb-preview">
          <h2 className="font-semibold">3. Check, then apply</h2>
          {plan.error ? (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{plan.error}</p>
          ) : (
            <>
              <ul className="max-h-60 divide-y divide-stone-100 overflow-y-auto rounded-xl text-sm ring-1 ring-stone-200">
                {plan.updates.map((u) => (
                  <li key={u.id} className="flex items-center gap-3 px-3 py-1.5">
                    <span className="min-w-0 flex-1 truncate">{u.name}</span>
                    <span className={`shrink-0 text-xs font-semibold ${u.movedKm != null && u.movedKm > FAR_MOVE_KM ? "text-red-700" : "text-stone-600"}`}>{km(u.movedKm)}</span>
                  </li>
                ))}
                {plan.skipped.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 bg-amber-50 px-3 py-1.5 text-amber-900"><span className="min-w-0 flex-1 truncate">{s.name}</span><span className="shrink-0 text-xs">{s.why}</span></li>
                ))}
              </ul>
              {plan.updates.some((u) => u.movedKm != null && u.movedKm > FAR_MOVE_KM) && (
                <p className="text-sm text-red-800">Red: that shop would move more than {FAR_MOVE_KM * 1000} m. Make sure the right shops are ticked and the pin is the building’s.</p>
              )}
              <button type="button" disabled={busy || plan.updates.length === 0} onClick={apply} className={btnPrimary} data-testid="sb-apply">{busy ? "Saving…" : `Apply to ${plan.updates.length} shop${plan.updates.length === 1 ? "" : "s"}`}</button>
            </>
          )}
        </section>
      )}

      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-xl px-4 py-3 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-800"}`} data-testid="sb-msg">{msg.text}</p>}
      {undo && undo.length > 0 && <button type="button" disabled={busy} onClick={undoIt} className={btnSecondary} data-testid="sb-undo">Undo this change</button>}
    </div>
  );
}
