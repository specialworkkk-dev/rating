"use client";

import { useEffect, useRef, useState } from "react";
import BoostCover from "@/components/BoostCover";
import DealsPager, { PageSizes } from "@/components/DealsPager";
import LkIcon from "@/components/look/LkIcon";
import { plain, short } from "@/components/look/words";
import OwnerProductCard from "@/components/OwnerProductCard";
import { useBackLayers } from "@/components/useBackLayers";
import { fmtRs } from "@/lib/dealsBillingCore";
import { categoryById } from "@/lib/dealsCore";
import { fmtClock, fmtWeekday } from "@/lib/dealsHours";
import { whatsappDigits, whatsappLink } from "@/lib/vendorMessage";

const fill = (text, vars) => Object.entries(vars).reduce((t, [k, v]) => t.replaceAll(`{${k}}`, v), text);
const inr = (n) => (n == null ? "" : `₹${Number(n).toLocaleString("en-IN")}`);
const LOCALE = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" };
const dayOf = (lang, key, opts = { day: "numeric", month: "short" }) => new Intl.DateTimeFormat(LOCALE[lang], { ...opts, timeZone: "Asia/Kolkata" }).format(new Date(`${key}T12:00:00+05:30`));
const plusDays = (key, n) => new Date(Date.parse(`${key}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const FILES = "image/jpeg,image/png,image/webp";
// The "Add a product" page stays open when fresh data starts the screen again (what was typed is kept by DealsManager).
let addOpenFor = null;

const Msg = ({ m }) => (m ? <p role={m.type === "error" ? "alert" : "status"} className={`lk-note ${m.type === "error" ? "lk-note-bad" : "lk-note-ok"}`}>{m.text}</p> : null);

/** A button that opens the phone's camera or gallery. */
const PickFile = ({ label, busy, onPick, main = false, testid, w, aria }) => (
  <label className={`lk-btn ${main ? "lk-go" : ""} ${busy ? "opacity-60" : ""} focus-within:outline-3 focus-within:outline-[#1d6fd8]`}>
    <LkIcon name="camera" />{busy ? w.dlUploading : label}
    <input type="file" accept={FILES} onChange={onPick} disabled={busy} className="sr-only" aria-label={aria} data-testid={testid} />
  </label>
);

/** One line of "Your shop": what it is, what is saved, and its form when opened. */
function Fold({ icon, title, value, done, children, testid }) {
  return (
    <details className="lk-fold" data-testid={testid}>
      <summary>
        <LkIcon name={icon} className="text-[var(--lk-green)]" />
        <span className="min-w-0 py-1">
          <span className="block">{title}</span>
          <span className={`block truncate text-sm font-normal ${done ? "text-[var(--lk-soft)]" : "text-[#7a4b00]"}`}>{value}</span>
        </span>
        <LkIcon name="down" className="lk-turn !h-5 !w-5" />
      </summary>
      <div className="lk-fold-in">{children}</div>
    </details>
  );
}

/** "Add a product" as its own page over the list: photo, name, price, last day, kind. The button stays at the bottom. */
function AddPage({ v, onClose }) {
  const { w, lang, f } = v;
  const box = useRef(null);
  useEffect(() => {
    const from = document.activeElement;
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.focus();
    const key = (e) => {
      if (document.querySelector("[data-plan-popup]")) return; // the payment card is on top of this page: the keys are for it
      if (e.key === "Escape") return onClose();
      if (e.key !== "Tab" || !box.current) return;
      // Keep Tab inside the page: the list behind it is covered.
      const items = [...box.current.querySelectorAll("a[href], button:not([disabled]), input:not([disabled])")].filter((el) => el.offsetParent !== null);
      const [first, last] = [items[0], items[items.length - 1]];
      const now = document.activeElement;
      if (e.shiftKey ? now === first || now === box.current : now === last) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = was;
      window.removeEventListener("keydown", key);
      from?.focus?.({ preventScroll: true });
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const days = [[w.dlNumToday, 0], [w.dlLkTomorrow, 1], [fill(w.dlLkDays, { n: 3 }), 2], [fill(w.dlLkDays, { n: 7 }), 6]].map(([label, n]) => [label, plusDays(v.minEnds, n)]).filter(([, k]) => k <= v.maxEnds);
  const priceBox = (k, label, ex, mode = "decimal") => (
    <label className="lk-field">{label}
      <input className="lk-num" inputMode={mode} value={f[k]} onChange={v.set(k)} placeholder={v.workedOut(k) || ex} />
    </label>
  );
  const told = f.category === "vegetables" || f.category === "food";
  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={short(w.dlAdd)} className="lk-full outline-none" data-testid="add-page">
      <div className="lk-full-top">
        <button type="button" onClick={onClose} aria-label={w.dlClose} className="lk-round !shadow-none"><LkIcon name="back" /></button>
        <h2 className="lk-h2 flex-1">{short(w.dlAdd)}</h2>
        <span className="lk-small">{fill(w.dlUsed, { a: v.deals.length, b: v.limit })}</span>
      </div>
      <form onSubmit={v.add}>
        <div className="lk-full-in">
          {v.speak}
          <div className="space-y-2.5">
            {v.canUploadPhoto ? (
              <label className={`lk-pick ${v.slotsFull ? "pointer-events-none opacity-60" : ""}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {v.photo?.url ? <img src={v.photo.url} alt="" /> : <LkIcon name="camera" className="!h-10 !w-10 self-end text-[var(--lk-green)]" />}
                <span className="self-start py-1.5">{v.uploading ? w.dlUploading : v.photo ? w.dlChangePhoto : w.dlAddPhoto}</span>
                <input type="file" accept={FILES} onChange={v.pickPhoto} disabled={v.uploading || v.slotsFull} className="sr-only" aria-label={w.dlAddPhoto} />
              </label>
            ) : (
              <p className="lk-small">{w.dlNoPhotos}</p>
            )}
            <Msg m={v.photoMsg} />
            {v.slotsOn && <p className="lk-small" data-testid="photo-slots">{fill(w.dlSlots, { a: v.bank.length, b: v.slots.limit })}</p>}
            {v.slotsFull && <p className="lk-note" data-testid="slots-full">{fill(w.dlSlotsFull, { n: v.slots.limit })}</p>}
            {v.canUploadPhoto && v.slotsOn && v.bank.length > 0 && <button type="button" onClick={() => v.setShowBank((x) => !x)} aria-expanded={v.showBank} className="lk-btn lk-wide" data-testid="reuse-toggle">{v.showBank ? w.dlReuseHide : w.dlReuse}</button>}
            {v.slotsOn && v.showBank && v.bank.length > 0 && (
              <div data-testid="reuse-bank">
                <p className="lk-small">{w.dlReuseHint}</p>
                <ul className="mt-1.5 grid grid-cols-4 gap-2">
                  {v.bank.map((p) => (
                    <li key={p.url}>
                      <button
                        type="button"
                        onClick={() => {
                          if (v.photo?.url && v.photo.url !== p.url) v.discardPhoto(v.photo); // an upload not saved yet is dropped (a photo some product uses is always kept)
                          v.setPhoto({ url: p.url, reused: true });
                          v.setShowBank(false);
                        }}
                        aria-label={p.name}
                        aria-pressed={v.photo?.url === p.url}
                        className={`lk-photo ring-3 ${v.photo?.url === p.url ? "ring-[var(--lk-green)]" : "ring-transparent"}`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url} alt={p.name} loading="lazy" className="aspect-square w-full object-cover" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <label className="lk-field">{w.dlName}
            <input value={f.name} onChange={v.set("name")} maxLength={60} placeholder={w.dlNameEx} required />
          </label>

          <div className="space-y-2.5">
            <div className="lk-three">
              {priceBox("oldPrice", w.dlOld, "1000")}
              {priceBox("newPrice", w.dlNew, "700")}
              {priceBox("percent", w.dlPct, "30", "numeric")}
            </div>
            {v.calcBad ? (
              <p role="alert" className="lk-note">{v.calcBad}</p>
            ) : v.calcOk && (v.calcOk.newPrice != null || v.calcOk.percent != null) ? (
              <div className="space-y-1" data-testid="price-preview" aria-live="polite">
                <p className="lk-small">{w.dlSeeAs}</p>
                <p className="lk-price">
                  {v.calcOk.newPrice != null && <b className="lk-tag">{inr(v.calcOk.newPrice)}</b>}
                  {v.calcOk.oldPrice != null && <s className="lk-was">{inr(v.calcOk.oldPrice)}</s>}
                  {v.calcOk.percent != null && <span className="lk-off">{fill(w.dlOff, { n: v.calcOk.percent })}</span>}
                </p>
              </div>
            ) : (
              <p className="lk-small">{w.dlPriceHint}</p>
            )}
          </div>

          <div className="space-y-2">
            <p className="font-bold">{w.dlUntil}</p>
            {days.length > 1 && (
              <div className="flex flex-wrap gap-2" role="group" aria-label={w.dlUntil}>
                {days.map(([label, k]) => <button key={k} type="button" aria-pressed={f.endsOn === k} onClick={() => v.setF((x) => ({ ...x, endsOn: k }))} className="lk-chip">{label}</button>)}
              </div>
            )}
            <label className="lk-field"><span className="sr-only">{w.dlUntil}</span>
              <input type="date" value={f.endsOn} min={v.minEnds} max={v.maxEnds} onChange={v.set("endsOn")} required />
            </label>
            <p className="lk-small">{fill(w.dlMaxDays, { n: v.maxDays })}{v.price > 0 && ` ${fill(w.dlCostRate, { p: fmtRs(Math.round(v.price * 100)) })}`}</p>
          </div>

          <div className="space-y-2">
            <p className="font-bold">{w.dlCategory}</p>
            {v.lari?.cat && v.suggested && v.suggested !== f.category && (
              <button type="button" onClick={() => v.setF((x) => ({ ...x, category: v.suggested }))} className="lk-btn lk-yellow" data-testid="cat-suggest">
                {categoryById(v.suggested)?.emoji} {fill(w.dlCatSuggest, { c: v.catName(categoryById(v.suggested)) })}
              </button>
            )}
            <div className="flex flex-wrap gap-2" role="group" aria-label={w.dlCategory}>
              {v.categories.map((c) => (
                <button key={c.id} type="button" aria-pressed={f.category === c.id} onClick={() => v.setF((x) => ({ ...x, category: x.category === c.id ? "" : c.id }))} className="lk-chip">{c.emoji} {v.catName(c)}</button>
              ))}
            </div>
            <p className={told ? "text-sm font-bold text-[var(--lk-green)]" : "lk-small"} data-testid="cat-hint">{told ? w.dlCatOn : w.dlCatHint}</p>
          </div>
        </div>
        <div className="lk-full-end">
          <div>
            {v.msg?.type === "error" && <Msg m={v.msg} />}
            {v.planOk && <p className="text-sm font-bold" data-testid="cost-preview">{fill(w.dlCostPreview, { d: v.planDays, p: fmtRs(Math.round(v.price * 100)), a: fmtRs(Math.round(v.price * 100) * v.planDays) })}</p>}
            <button disabled={v.saving || v.uploading} className="lk-btn lk-go lk-big lk-wide">{v.saving ? w.dlAdding : w.dlAddBtn}</button>
          </div>
        </div>
      </form>
    </div>
  );
}

/**
 * The lari owner's products screen in the new look. DealsManager keeps every rule, number and request; this decides only what is seen
 * first: today's visitors, one big "Add a product", the products as short rows, and the shop's settings as lines to open.
 */
export default function LkLari(v) {
  const { w, lang, loc, fee, numbers: n, deals, ended } = v;
  const [adding, setAdding] = useState(() => addOpenFor === v.who && v.msg?.type !== "ok" && Boolean(loc) && !v.needFront && !v.full);
  const show = (on) => {
    addOpenFor = on ? v.who : null;
    setAdding(on);
  };
  useEffect(() => {
    if (!adding) addOpenFor = null; // closed for whatever reason (also: fresh data came in the moment the product was saved): it must not open again by itself
  }, [adding]);
  useBackLayers(adding ? 1 : 0, () => show(false)); // the phone's Back button closes the page, what was typed stays
  // Added: back to the list, where the new product is on top.
  const wasSaving = useRef(false);
  useEffect(() => {
    if (wasSaving.current && !v.saving && v.msg?.type === "ok") {
      show(false);
      requestAnimationFrame(() => v.liveTop.current?.scrollIntoView({ block: "start" }));
    }
    wasSaving.current = v.saving;
  }, [v.saving, v.msg]); // eslint-disable-line react-hooks/exhaustive-deps

  const endKey = (d) => new Date(d.endsAt);
  const endFmt = new Intl.DateTimeFormat(LOCALE[lang], { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  const product = (d, gone = false) => (
    <OwnerProductCard key={d.id} look d={d} w={w} ended={gone} endLabel={fill(gone ? w.dlEndedOn : w.dlUntilDay, { d: endFmt.format(endKey(d)) })} daysLeft={gone ? undefined : v.daysLeft(d)} onRemove={() => v.remove(d)} removing={v.removing === d.id} removeError={v.removeErr?.id === d.id ? v.removeErr.text : null} update={v.upProps(d)} />
  );

  // ---- the shop's own things: each form is used in "do this first" (while it is missing) and in the "Your shop" lines
  const photoForm = (
    <>
      <p className="lk-small">{w.dlFrontHint}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {v.front && <img src={v.front} alt={short(w.dlFrontTitle)} className="aspect-[16/10] w-full rounded-xl object-cover" />}
      <PickFile w={w} main={!v.front} busy={v.frontBusy} onPick={v.pickFront} label={v.front ? w.dlFrontChange : w.dlFrontAdd} aria={short(w.dlFrontTitle)} />
      <Msg m={v.frontMsg} />
    </>
  );
  const placeForm = (
    <>
      {loc && !v.editingLoc ? (
        <>
          <p className="break-words">{[loc.address, loc.area].filter(Boolean).join(", ")}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => v.setEditingLoc(true)} className="lk-btn flex-1">{w.dlChangeLoc}</button>
            <a href={`https://www.google.com/maps?q=${loc.lat},${loc.lng}`} target="_blank" rel="noopener noreferrer" className="lk-btn flex-1">{plain(w.dlCheckMap)}</a>
          </div>
        </>
      ) : (
        <form onSubmit={v.saveLocation} className="space-y-3.5">
          <p className="lk-small">{w.dlStand}</p>
          <button type="button" onClick={v.useMyLocation} disabled={v.locating} className={`lk-btn lk-wide ${v.locDraft.lat === "" ? "lk-yellow" : ""}`}><LkIcon name="pin" />{v.locating ? w.dlFinding : plain(w.dlUseLoc)}</button>
          {Number.isFinite(Number(v.locDraft.lat)) && v.locDraft.lat !== "" && !v.rough && <p className="text-sm font-bold text-[var(--lk-green)]">{w.dlFound}</p>}
          <label className="lk-field">{w.dlArea}<input value={v.locDraft.area} onChange={(e) => v.setLocDraft((d) => ({ ...d, area: e.target.value }))} maxLength={60} placeholder={w.dlAreaEx} /></label>
          <label className="lk-field">{w.dlAddress}<input value={v.locDraft.address} onChange={(e) => v.setLocDraft((d) => ({ ...d, address: e.target.value }))} maxLength={160} placeholder={w.dlAddressEx} /></label>
          <div className="flex gap-2">
            <button disabled={v.savingLoc || v.locating || v.locDraft.lat === ""} className="lk-btn lk-go flex-1">{v.savingLoc ? w.dlSaving : w.dlSaveLoc}</button>
            {loc && <button type="button" onClick={() => { v.setEditingLoc(false); v.setLocDraft(loc); v.setLocMsg(null); }} className="lk-btn">{w.cancel}</button>}
          </div>
          {v.locDraft.lat === "" && <p className="lk-small">{w.dlSaveLocFirst}</p>}
        </form>
      )}
      <Msg m={v.locMsg} />
      {v.lari?.loc && v.locDenied && (
        <div className="lk-note space-y-2" data-testid="loc-help">
          <p className="font-bold">{w.dlLocHelpTitle}</p>
          <p>{w.dlLocHelp1}</p>
          <p>{w.dlLocHelp2}</p>
          <p>{w.dlLocHelp3}</p>
          {whatsappDigits(v.supportPhone) && <a href={whatsappLink(v.supportPhone, fill(w.dlLocAskMsg, { name: v.shopName, link: typeof location === "undefined" ? "" : `${location.origin}/deals/${v.slug}` }))} target="_blank" rel="noopener noreferrer" className="lk-btn lk-go lk-wide" data-testid="loc-ask">{w.dlLocAsk}</a>}
        </div>
      )}
    </>
  );
  const steps = [v.canUploadPhoto && [short(w.dlFrontTitle), !v.needFront, photoForm], [short(w.dlWhere), Boolean(loc), placeForm], [short(w.dlAdd), false, null]].filter(Boolean);
  const nowStep = steps.findIndex(([, done]) => !done);
  const ready = Boolean(loc) && !v.needFront;
  const hoursSaved = v.savedHours.open || v.savedHours.close;
  const findShown = v.guideOn || v.savedLandmark || v.entrance; // stays while something is saved, so the owner can always change or remove it
  const starting = !ready && !deals.length && !ended.length; // a new shop: only the steps, until there is something to see or do
  const feeBad = fee && (fee.state === "late" || fee.state === "today" || fee.state === "soon");

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {v.holdTill && <p className="lk-note" data-testid="boost-hold">{fill(w.bstCovHold, { d: dayOf(lang, v.holdTill) })}</p>}
      {v.boost && <BoostCover w={w} lang={lang} boost={v.boost} products={v.seenByCustomers} today={v.minEnds} maxDays={v.maxDays} price={v.price} onKeep={v.keepForBoost} />}

      {!ready && (
        <ol className="grid gap-2.5" data-testid="first-steps">
          {steps.map(([title, done, form], i) => (
            <li key={title} className="lk-card lk-pad" aria-current={i === nowStep ? "step" : undefined}>
              <div className={`flex items-center gap-3 ${i === nowStep ? "" : "text-[var(--lk-soft)]"}`}>
                <span className={`lk-step ${i === nowStep ? "" : "!bg-[var(--lk-green-soft)] !text-[var(--lk-green)]"}`} aria-hidden="true">{done ? "✓" : i + 1}</span>
                <h2 className="lk-h2">{title}</h2>
              </div>
              {i === nowStep && <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3">{form}</div>}
            </li>
          ))}
        </ol>
      )}

      {v.hereCard}

      {n && !starting && (
        <section className="lk-card" data-testid="numbers-card" aria-label={w.dlNumTitle}>
          <h2 className="lk-pad !pb-0 font-bold">{w.dlNumTitle} · {w.dlNumToday}</h2>
          <div className="grid grid-cols-3 px-1.5" data-testid="numbers-today">
            {[[n.today.open, w.dlNumOpen], [n.today.directions, w.dlNumDir], [n.today.call, w.dlNumCall]].map(([x, label]) => <p key={label} className="lk-stat"><b>{x}</b><span>{label}</span></p>)}
          </div>
          <details className="lk-fold border-t border-[var(--lk-line)]">
            <summary className="!min-h-12 text-[0.9375rem]">{w.dlLkMore}<LkIcon name="down" className="lk-turn !h-5 !w-5" /></summary>
            <div className="lk-fold-in">
              <table className="w-full text-left text-[0.9375rem] tabular-nums">
                <thead><tr className="lk-small"><th /><th className="px-1 text-right align-bottom font-semibold">{w.dlNumOpen}</th><th className="px-1 text-right align-bottom font-semibold">{w.dlNumDir}</th><th className="pl-1 text-right align-bottom font-semibold">{w.dlNumCall}</th></tr></thead>
                <tbody>
                  {[[w.dlNumToday, n.today], [w.dlNumYest, n.yesterday], [w.dlNum7, n.week], [w.dlNum30, n.month]].map(([label, x]) => (
                    <tr key={label} className="border-t border-[var(--lk-line)]"><th scope="row" className="py-2 pr-1 font-semibold">{label}</th><td className="px-1 text-right">{x.open}</td><td className="px-1 text-right">{x.directions}</td><td className="pl-1 text-right">{x.call}</td></tr>
                  ))}
                </tbody>
              </table>
              {n.today.open + n.today.directions + n.today.call === 0 && <p className="lk-small">{w.dlNumNone}</p>}
              <p className="lk-small">{w.dlNumHint}</p>
              {deals.length > 0 && (
                <div data-testid="reaction-total">
                  <p className="font-bold">{w.dlStatTitle}</p>
                  <p>{[["clicks", w.dlStatClicks], ["likes", w.dlStatLikes], ["shares", w.dlStatShares]].map(([k, label]) => `${deals.reduce((t, d) => t + (d.stats?.[k] || 0), 0)} ${label}`).join(" · ")}</p>
                  <p className="lk-small">{w.dlStatHint}</p>
                </div>
              )}
            </div>
          </details>
        </section>
      )}

      {fee && (
        <section className={`lk-note ${fee.state === "late" ? "lk-note-bad" : feeBad ? "" : "!bg-white !text-inherit shadow-[0_0_0_1px_var(--lk-line)]"}`} data-testid="fee-card" aria-label={w.dlFeeTitle}>
          <p className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span>{w.dlFeeTitle}</span>
            <span><b className="lk-num text-xl">{fmtRs(Math.round(fee.amount * 100))}</b> {w.dlFeePer}</span>
          </p>
          {fee.due && (
            <p data-testid="fee-due">
              {fill(w.dlFeeDue, { d: dayOf(lang, fee.due, { day: "numeric", month: "short", year: "numeric" }) })}
              {fee.state === "today" && <b> · {w.dlFeeToday}</b>}
              {fee.state === "soon" && <b> · {fill(fee.days === 1 ? w.dlFeeSoon1 : w.dlFeeSoon, { n: fee.days })}</b>}
            </p>
          )}
          {fee.state === "late" && <p role="alert" className="font-bold" data-testid="fee-late">{fill(fee.days === -1 ? w.dlFeeLate1 : w.dlFeeLate, { n: -fee.days })}</p>}
        </section>
      )}

      {!starting && <section className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {ready && (
          <button type="button" onClick={() => { v.setMsg(null); show(true); }} disabled={v.full} className="lk-btn lk-go lk-big lk-wide" data-testid="open-add"><LkIcon name="plus" />{short(w.dlAdd)}</button>
        )}
        {ready && v.full && <p className="lk-note">{fill(w.dlFull, { n: v.limit })}</p>}
        {v.shownCount > v.limit && <p className="lk-note" data-testid="over-limit">{fill(w.dlOverLimit, { b: v.limit, n: v.shownCount - v.limit })}</p>}
        <div ref={v.liveTop} className="flex scroll-mt-4 flex-wrap items-center justify-between gap-2">
          <h2 className="lk-h2">{w.dlYours} <span className="font-semibold text-[var(--lk-soft)] tabular-nums">{fill(w.dlUsed, { a: deals.length, b: v.limit })}</span></h2>
          {v.sizesShown && <PageSizes w={w} size={v.pageSize} onSize={v.pickSize} />}
        </div>
        {!adding && <Msg m={v.msg} />}
        <Msg m={v.upMsg} />
        {(v.price > 0 || v.bill.paise > 0) && <p className="lk-small" data-testid="bill-so-far">{fill(w.dlBillSoFar, { a: fmtRs(v.bill.paise), days: v.bill.days })}</p>}
        {v.keepable.length >= 2 && <button type="button" onClick={v.keepAll} disabled={v.keeping} className="lk-btn lk-yellow lk-wide" data-testid="keep-all">{v.keeping ? w.dlKeepAllBusy : fill(w.dlKeepAll, { n: v.keepable.length })}</button>}
        {deals.length === 0 ? <p className="lk-card px-4 py-7 text-center text-[var(--lk-soft)]">{w.dlLkNone}</p> : <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">{v.liveView.items.map((d) => product(d))}</ul>}
        <DealsPager w={w} page={v.liveView.page} pages={v.liveView.pages} onPage={(x) => v.turnPage("live", x, v.liveTop)} label={w.dlYours} />
      </section>}

      {ended.length > 0 && (
        <section ref={v.endedTop} className="grid scroll-mt-4 grid-cols-[minmax(0,1fr)] gap-3" data-testid="ended-section">
          <div>
            <h2 className="lk-h2">{w.dlEndedTitle}</h2>
            <p className="lk-small">{v.full ? w.dlEndedFull : w.dlEndedHint}</p>
          </div>
          <ul className="grid grid-cols-[minmax(0,1fr)] gap-3">{v.endedView.items.map((d) => product(d, true))}</ul>
          <DealsPager w={w} page={v.endedView.page} pages={v.endedView.pages} onPage={(x) => v.turnPage("ended", x, v.endedTop)} label={w.dlEndedTitle} />
        </section>
      )}

      <section className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <h2 className="lk-h2">{w.dlLkShop}</h2>
        <div className="lk-card overflow-hidden" data-testid="setup-fold">
          {v.canUploadPhoto && !v.needFront && <Fold icon="camera" title={short(w.dlFrontTitle)} value="✓" done testid="fold-photo">{photoForm}</Fold>}
          {loc && <Fold icon="pin" title={short(w.dlWhere)} value={loc.area} done testid="fold-place">{placeForm}</Fold>}
          <Fold icon="phone" title={short(w.dlPhoneTitle)} value={v.savedPhone || w.dlLkNotSet} done={Boolean(v.savedPhone)} testid="shop-phone">
            <form onSubmit={v.savePhone} className="space-y-3">
              <p className="lk-small">{w.dlPhoneHint}</p>
              <label className="lk-field"><span className="sr-only">{short(w.dlPhoneTitle)}</span><input type="tel" inputMode="tel" autoComplete="tel" value={v.phone} onChange={(e) => v.setPhone(e.target.value)} maxLength={20} placeholder={w.dlPhonePh} /></label>
              <button disabled={v.savingPhone || v.phone.trim() === v.savedPhone} className="lk-btn lk-go lk-wide">{v.savingPhone ? w.dlSaving : w.dlPhoneSave}</button>
            </form>
            <Msg m={v.phoneMsg} />
          </Fold>
          <Fold icon="clock" title={short(w.dlHoursTitle)} value={hoursSaved ? `${fmtClock(v.savedHours.open, lang)} – ${fmtClock(v.savedHours.close, lang)}` : w.dlLkNotSet} done={Boolean(hoursSaved)} testid="shop-hours">
            <form onSubmit={v.saveHours} className="space-y-3">
              <p className="lk-small">{w.dlHoursHint}</p>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="lk-field">{w.dlHoursOpen}<input type="time" value={v.hours.open} onChange={(e) => v.setHours((h) => ({ ...h, open: e.target.value }))} data-testid="hours-open" /></label>
                <label className="lk-field">{w.dlHoursClose}<input type="time" value={v.hours.close} onChange={(e) => v.setHours((h) => ({ ...h, close: e.target.value }))} data-testid="hours-close" /></label>
              </div>
              <label className="lk-field">{w.dlHoursClosedDay}
                <select value={v.hours.closedDay} onChange={(e) => v.setHours((h) => ({ ...h, closedDay: e.target.value }))} data-testid="hours-day">
                  <option value="">{w.dlHoursNoDay}</option>
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{fmtWeekday(d, lang, true)}</option>)}
                </select>
              </label>
              <div className="flex flex-wrap gap-2">
                <button disabled={v.savingHours || JSON.stringify(v.hours) === JSON.stringify(v.savedHours)} className="lk-btn lk-go flex-1" data-testid="hours-save">{v.savingHours ? w.dlSaving : w.dlHoursSave}</button>
                {hoursSaved && <button type="button" disabled={v.savingHours} onClick={() => v.saveHours(null, true)} className="lk-btn">{w.dlHoursClear}</button>}
              </div>
            </form>
            <Msg m={v.hoursMsg} />
          </Fold>
          {findShown && (
            <Fold icon="star" title={short(w.dlFindTitle)} value={v.savedLandmark || (v.entrance ? "✓" : w.dlLkNotSet)} done={Boolean(v.savedLandmark || v.entrance)} testid="find-us">
              <p className="lk-small">{w.dlFindHint}</p>
              <form onSubmit={v.saveLandmark} className="space-y-3">
                <label className="lk-field">{w.dlLmLabel}<input type="text" maxLength={80} value={v.landmark} placeholder={w.dlLmPh} onChange={(e) => v.setLandmark(e.target.value)} data-testid="landmark-input" /></label>
                <button disabled={v.savingLm || v.landmark.trim() === v.savedLandmark} className="lk-btn lk-go lk-wide" data-testid="landmark-save">{v.savingLm ? w.dlSaving : w.dlLmSave}</button>
              </form>
              <Msg m={v.lmMsg} />
              {v.canUploadPhoto && (
                <>
                  <p className="font-bold">{w.dlEntTitle}</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {v.entrance && <img src={v.entrance} alt={w.dlEntTitle} className="aspect-[16/10] w-full rounded-xl object-cover" data-testid="entrance-preview" />}
                  <div className="flex flex-wrap gap-2">
                    <PickFile w={w} busy={v.entBusy} onPick={v.pickEntrance} label={plain(v.entrance ? w.dlEntChange : w.dlEntAdd)} aria={w.dlEntTitle} testid="entrance-file" />
                    {v.entrance && <button type="button" disabled={v.entBusy} onClick={v.removeEntrance} className="lk-btn">{w.dlEntRemove}</button>}
                  </div>
                  <Msg m={v.entMsg} />
                </>
              )}
            </Fold>
          )}
        </div>
      </section>

      {adding && <AddPage v={v} onClose={() => show(false)} />}
    </div>
  );
}
