"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { btnPrimary, btnSecondary, card } from "@/components/ui";

const LOCALE = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" };
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => (v && k in v ? v[k] : `{${k}}`));
const inr = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
const TONE = {
  requested: "bg-amber-50 text-amber-900 ring-amber-200",
  approved: "bg-sky-50 text-sky-900 ring-sky-200",
  scheduled: "bg-violet-50 text-violet-900 ring-violet-200",
  live: "bg-emerald-50 text-emerald-900 ring-emerald-200",
  ended: "bg-stone-100 text-stone-700 ring-stone-200",
  rejected: "bg-red-50 text-red-800 ring-red-200",
  cancelled: "bg-stone-100 text-stone-700 ring-stone-200",
  lapsed: "bg-stone-100 text-stone-700 ring-stone-200",
};
const MAX_W = 1200; // a banner is twice as wide as tall
const MAX_H = 600;

/** A picture cropped to the banner's shape (2:1) and shrunk, ready to upload. */
async function bannerBlob(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = MAX_W;
    canvas.height = MAX_H;
    const ctx = canvas.getContext("2d");
    const scale = Math.max(MAX_W / img.width, MAX_H / img.height); // cover
    const w = img.width * scale;
    const h = img.height * scale;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, MAX_W, MAX_H);
    ctx.drawImage(img, (MAX_W - w) / 2, (MAX_H - h) / 2, w, h);
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * The owner's Boost page: pick what (featured shop or banner), where, how long and the start day; see the price; send the request.
 * Below it: their bookings with the state, how to pay, and how many people saw and tapped each one.
 * `w` = the words (t.bst*), `slug` = the shop's password-link name when this is the products-only app.
 */
export default function BoostScreen({ w, lang = "en", slug = null }) {
  const [view, setView] = useState(null);
  const [loadErr, setLoadErr] = useState(null);
  const [type, setType] = useState("");
  const [areaId, setAreaId] = useState("");
  const [days, setDays] = useState(0);
  const [startsOn, setStartsOn] = useState("");
  const [useFree, setUseFree] = useState(false);
  const [note, setNote] = useState("");
  const [pic, setPic] = useState(null); // { url, preview }
  const [picBusy, setPicBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [ask, setAsk] = useState(null); // the booking being cancelled
  const [copied, setCopied] = useState(false);
  const fileRef = useRef(null);
  const hx = useMemo(() => (slug ? { "x-deals-slug": slug } : {}), [slug]);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard/boost", { headers: hx, cache: "no-store" });
      if (!res.ok) throw new Error();
      setView(await res.json());
    } catch {
      setLoadErr(true);
    }
  }, [hx]);
  useEffect(() => {
    load();
  }, [load]);

  // The words for what the server said (its own messages are in English, so the page uses its own by the answer's code).
  const why = (json) => w[`bstE_${json?.code}`] || (json?.code === "paused" ? w.bstPaused : json?.code === "location" ? w.bstNeedLoc : json?.code === "plan" ? w.bstPlan : null) || w.bstE_gen;
  const day = (d) => (d ? new Date(`${d}T12:00:00+05:30`).toLocaleDateString(LOCALE[lang] || "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : "");
  const daysText = (n) => (n === 1 ? w.bstDay1 : fill(w.bstDays, { n }));

  // Start with the first kind that has an offer, today as the start day.
  const offers = view?.cfg?.offers;
  const kinds = useMemo(() => ["featured", "banner"].filter((k) => offers?.[k]?.length), [offers]);
  useEffect(() => {
    if (!view) return;
    setStartsOn((v) => v || view.today);
    setType((t) => (t && kinds.includes(t) ? t : kinds[0] || ""));
  }, [view, kinds]);

  const areas = type ? offers?.[type] || [] : [];
  const area = areas.find((a) => a.id === areaId) || null;
  useEffect(() => {
    if (!areas.length) return;
    setAreaId((id) => (areas.some((a) => a.id === id) ? id : areas[0].id));
  }, [type, areas]);
  const lengths = area ? Object.keys(area.prices).map(Number).sort((a, b) => a - b) : [];
  useEffect(() => {
    if (!lengths.length) return;
    setDays((d) => (lengths.includes(d) ? d : lengths[0]));
  }, [areaId, type]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = area && days ? area.prices[days] : null;
  const disc = view?.shop?.discountPct || 0;
  const free = view?.shop?.free || 0;
  const price = list == null ? null : useFree ? 0 : Math.round(list * (1 - disc / 100));
  const maxDay = view ? new Date(Date.parse(`${view.today}T00:00:00Z`) + view.cfg.maxAheadDays * 86400e3).toISOString().slice(0, 10) : "";

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPicBusy(true);
    setMsg(null);
    try {
      const blob = await bannerBlob(file);
      const fd = new FormData();
      fd.append("file", blob, "banner.jpg");
      const res = await fetch("/api/dashboard/boost/image", { method: "POST", headers: hx, body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(w.bstE_upload);
      setPic({ url: json.url, preview: URL.createObjectURL(blob) });
    } catch (err) {
      setMsg({ ok: false, text: err?.message || w.bstE_upload });
    } finally {
      setPicBusy(false);
    }
  }

  async function send() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/dashboard/boost", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...hx },
        body: JSON.stringify({ type, areaId, days, startsOn, useFree, note: note.trim() || undefined, image: type === "banner" ? pic?.url : undefined }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(why(json));
      setView(json);
      const made = json.boosts?.find((b) => b.id === json.id);
      setMsg({ ok: true, text: made?.status === "paid" ? w.bstSentLive : made?.status === "approved" ? w.bstSentPay : w.bstSent });
      setPic(null);
      setUseFree(false);
      setNote("");
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function cancel(id) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/dashboard/boost/${id}`, { method: "DELETE", headers: hx });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(why(json));
      setView(json);
      setAsk(null);
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function copyUpi(text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  if (loadErr) return <p className={`${card} text-sm text-red-800`} role="alert">{w.bstE_gen}</p>;
  if (!view) return <p className={`${card} text-sm text-stone-600`}>…</p>;

  const reasonText = view.reason === "paused" ? w.bstPaused : view.reason === "location" ? w.bstNeedLoc : view.reason === "plan" ? w.bstPlan : null;
  const canOrder = !view.reason && kinds.length > 0;
  const needPic = type === "banner" && !pic;
  const awaiting = view.boosts.some((b) => b.status === "approved" && b.state !== "lapsed" && b.price > 0);
  const pay = view.cfg.pay;

  return (
    <div className="space-y-5" data-testid="boost-screen">
      <section className={`${card} space-y-3`}>
        <h2 className="text-lg font-bold">{w.bstTitle}</h2>
        <p className="text-sm text-stone-700">{w.bstIntro}</p>
        {reasonText && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200" role="status">{reasonText}</p>}
        {!reasonText && !kinds.length && <p className="rounded-xl bg-stone-100 px-3 py-2 text-sm text-stone-700">{w.bstNone}</p>}

        {canOrder && (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-semibold">{w.bstWhat}</p>
              <div className="mt-1 grid gap-2 sm:grid-cols-2">
                {kinds.map((k) => (
                  <button key={k} type="button" onClick={() => setType(k)} aria-pressed={type === k} data-testid={`boost-type-${k}`} className={`rounded-2xl px-4 py-3 text-left ring-2 ${type === k ? "bg-ink text-white ring-ink" : "bg-stone-50 text-stone-900 ring-stone-200"}`}>
                    <span className="block text-base font-bold">{k === "featured" ? "⭐ " : "🖼 "}{k === "featured" ? w.bstFeatured : w.bstBanner}</span>
                    <span className={`block text-xs ${type === k ? "text-white/80" : "text-stone-600"}`}>{k === "featured" ? w.bstFeaturedHint : w.bstBannerHint}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold">{w.bstWhere}</p>
              <div className="mt-1 space-y-2">
                {areas.map((a) => (
                  <label key={a.id} className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm ring-2 ${areaId === a.id ? "bg-sky-50 ring-sky-600" : "bg-stone-50 ring-stone-200"}`}>
                    <input type="radio" name="boost-area" checked={areaId === a.id} onChange={() => setAreaId(a.id)} className="size-4" />
                    <span className="font-medium">{a.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold">{w.bstHow}</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {lengths.map((n) => (
                  <button key={n} type="button" onClick={() => setDays(n)} aria-pressed={days === n} data-testid={`boost-days-${n}`} className={`rounded-xl px-3 py-2 text-sm font-semibold ${days === n ? "bg-ink text-white" : "bg-stone-100 text-stone-800"}`}>
                    {daysText(n)} · {inr(area.prices[n])}
                  </button>
                ))}
              </div>
            </div>

            <label className="block text-sm font-semibold">
              {w.bstStart}
              <input type="date" value={startsOn} min={view.today} max={maxDay} onChange={(e) => setStartsOn(e.target.value)} className="mt-1 block w-full max-w-xs rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base" data-testid="boost-start" />
            </label>

            {type === "banner" && (
              <div className="space-y-2">
                <p className="text-sm font-semibold">{w.bstPicture}</p>
                <p className="text-xs text-stone-600">{w.bstPictureHint}</p>
                {pic && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={pic.preview} alt="" className="aspect-[2/1] w-full max-w-sm rounded-xl object-cover ring-1 ring-stone-200" data-testid="boost-preview" />
                )}
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="sr-only" data-testid="boost-file" />
                <button type="button" disabled={picBusy} onClick={() => fileRef.current?.click()} className={btnSecondary}>
                  {picBusy ? w.bstUploading : pic ? w.bstChangePicture : w.bstPickPicture}
                </button>
              </div>
            )}

            {free > 0 && (
              <label className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={useFree} onChange={(e) => setUseFree(e.target.checked)} className="size-4" data-testid="boost-free" />
                {fill(w.bstFree, { n: free })}
              </label>
            )}

            <label className="block text-sm font-semibold">
              {w.bstNote}
              <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className="mt-1 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base" />
            </label>

            <div className="rounded-2xl bg-stone-50 px-4 py-3 ring-1 ring-stone-200" data-testid="boost-price">
              {price == null ? (
                <p className="text-sm text-stone-600">{w.bstPickChoice}</p>
              ) : (
                <>
                  <p className="text-sm text-stone-600">{w.bstPrice}</p>
                  <p className="text-2xl font-extrabold">{price === 0 ? w.bstFreeBoost : inr(price)}</p>
                  {!useFree && disc > 0 && <p className="text-xs text-emerald-800">{fill(w.bstListPrice, { a: inr(list) })} · {fill(w.bstOffPct, { p: disc })}</p>}
                </>
              )}
            </div>
            <button type="button" onClick={send} disabled={busy || picBusy || price == null || needPic || !startsOn} className={`${btnPrimary} w-full !py-3 !text-base`} data-testid="boost-send">
              {busy ? w.bstSending : w.bstSend}
            </button>
          </div>
        )}
        {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`} data-testid="boost-msg">{msg.text}</p>}
      </section>

      {awaiting && (
        <section className={`${card} space-y-2 ring-2 ring-sky-300`} data-testid="boost-pay">
          <h3 className="font-bold">{w.bstPayTitle}</h3>
          {pay.upi && (
            <>
              <p className="text-sm">{w.bstPayTo}</p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="rounded-lg bg-stone-100 px-3 py-2 text-base font-bold break-all">{pay.upi}</code>
                <button type="button" onClick={() => copyUpi(pay.upi)} className={btnSecondary}>{copied ? w.bstPayCopied : w.bstPayCopy}</button>
              </div>
            </>
          )}
          {pay.name && <p className="text-sm">{fill(w.bstPayName, { n: pay.name })}</p>}
          {pay.note && <p className="text-sm text-stone-700">{pay.note}</p>}
          <ul className="space-y-1 text-sm font-semibold">
            {view.boosts.filter((b) => b.status === "approved" && b.state !== "lapsed" && b.price > 0).map((b) => (
              <li key={b.id}>{fill(w.bstPayUpi, { a: inr(b.price) })} <span className="font-normal text-stone-500">· {fill(w.bstReq, { id: b.id.slice(-6).toUpperCase() })}</span></li>
            ))}
          </ul>
          <p className="text-sm text-stone-700">{w.bstPayThen}</p>
          {view.cfg.phone && <a href={`tel:${view.cfg.phone.replace(/[^\d+]/g, "")}`} className={`${btnSecondary} !inline-flex`}>📞 {w.bstCall}: {view.cfg.phone}</a>}
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">{w.bstMine}</h2>
        {!view.boosts.length && <p className={`${card} text-sm text-stone-600`}>{w.bstNoneYet}</p>}
        {view.boosts.map((b) => (
          <article key={b.id} className={`${card} space-y-2`} data-testid="boost-item" data-state={b.state}>
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 flex-1 font-bold">{b.type === "featured" ? "⭐ " : "🖼 "}{b.type === "featured" ? w.bstFeatured : w.bstBanner}</p>
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${TONE[b.state] || TONE.ended}`}>{fill(w[`bstS_${b.state}`] || b.state, { d: day(b.startsOn) })}</span>
            </div>
            <p className="text-sm text-stone-700">{b.areaLabel} · {daysText(b.days)} · {fill(w.bstDates, { a: day(b.startsOn), b: day(b.endsOn) })}</p>
            <p className="text-sm font-semibold">{b.price === 0 ? w.bstFreeBoost : inr(b.price)} <span className="text-xs font-normal text-stone-500">· {fill(w.bstReq, { id: b.id.slice(-6).toUpperCase() })}</span></p>
            {b.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={b.image} alt="" loading="lazy" className="aspect-[2/1] w-full max-w-xs rounded-lg object-cover ring-1 ring-stone-200" />
            )}
            {(b.state === "rejected" || b.state === "cancelled") && b.adminNote && <p className="text-sm text-stone-700">{fill(w.bstWhy, { r: b.adminNote })}</p>}
            {["live", "ended", "scheduled"].includes(b.state) && (
              <p className="text-sm text-stone-700">
                👀 {fill(w.bstSeen, { n: b.views })} · 👆 {fill(w.bstTaps, { n: b.clicks })} <span className="text-xs text-stone-500">({w.bstStatsNote})</span>
              </p>
            )}
            {(b.status === "requested" || b.status === "approved") && b.state !== "lapsed" && (
              ask === b.id ? (
                <div className="flex flex-wrap items-center gap-2" role="alertdialog" aria-label={w.bstCancelAsk}>
                  <span className="text-sm font-semibold">{w.bstCancelAsk}</span>
                  <button type="button" disabled={busy} onClick={() => cancel(b.id)} className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white">{w.bstCancelYes}</button>
                  <button type="button" onClick={() => setAsk(null)} className={btnSecondary}>{w.bstNo}</button>
                </div>
              ) : (
                <button type="button" onClick={() => setAsk(b.id)} className="text-sm font-semibold text-red-700 underline" data-testid="boost-cancel">{w.bstCancel}</button>
              )
            )}
          </article>
        ))}
        {view.cfg.terms && (
          <details className={`${card} text-sm`}>
            <summary className="cursor-pointer font-semibold">{w.bstTerms}</summary>
            <p className="mt-2 whitespace-pre-line text-stone-700">{view.cfg.terms}</p>
          </details>
        )}
      </section>
    </div>
  );
}
