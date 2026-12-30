"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BoostCover from "@/components/BoostCover";
import { btnPrimary, btnSecondary, card } from "@/components/ui";
import { holdDays } from "@/lib/boostCore";
import { fmtRs } from "@/lib/dealsBillingCore";
import { withPhotoImage } from "@/lib/readPhoto";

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
const addDay = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);
const bigBtn = "!py-3 !text-base";

/** A picture cropped to the banner's shape (2:1) and shrunk, ready to upload. */
function bannerBlob(file) {
  return withPhotoImage(file, (img) => {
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
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  });
}

/** The three plain steps of the whole thing, shown on top and again after sending. `now` (1 to 3) lights the one that is happening. */
function Flow({ w, now = 0 }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-3" data-testid="boost-flow">
      {[w.bstFlow1, w.bstFlow2, w.bstFlow3].map((text, i) => (
        <li key={i} className={`flex items-start gap-3 rounded-xl px-3 py-2.5 text-sm ring-1 ${now === i + 1 ? "bg-sky-50 font-semibold text-sky-950 ring-sky-300" : now > i + 1 ? "bg-emerald-50 text-emerald-900 ring-emerald-200" : "bg-stone-50 text-stone-800 ring-stone-200"}`}>
          <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${now > i + 1 ? "bg-emerald-600 text-white" : now === i + 1 ? "bg-sky-600 text-white" : "bg-stone-300 text-stone-800"}`}>{now > i + 1 ? "✓" : i + 1}</span>
          <span>{text}</span>
        </li>
      ))}
    </ol>
  );
}

/** Where a booking is on its way: Asked → Approved → Paid → Running. */
function Track({ b, w }) {
  const at = { requested: 1, approved: 2, scheduled: 3, live: 4, ended: 4 }[b.state];
  if (!at) return null;
  const labels = [w.bstT_asked, w.bstT_ok, w.bstT_paid, w.bstT_live];
  return (
    <ol className="flex items-center gap-1" aria-label={labels[at - 1]} data-testid="boost-track">
      {labels.map((label, i) => (
        <li key={label} className="flex flex-1 flex-col items-center gap-1 text-center">
          <span className={`h-1.5 w-full rounded-full ${i + 1 <= at ? (b.state === "ended" ? "bg-stone-400" : "bg-emerald-500") : "bg-stone-200"}`} />
          <span className={`text-[11px] leading-tight ${i + 1 === at && b.state !== "ended" ? "font-bold text-stone-900" : "text-stone-500"}`}>{label}</span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The owner's Boost page, one small step at a time: what, where, when (and the picture for a banner), then check and send.
 * Below it: their bookings, each with where it is on its way, what to do next (and how to pay), and how many people saw and tapped it.
 * `w` = the words (t.bst*), `slug` = the shop's password-link name when this is the products-only app.
 */
export default function BoostScreen({ w, lang = "en", slug = null }) {
  const [view, setView] = useState(null);
  const [loadErr, setLoadErr] = useState(null);
  const [step, setStep] = useState(0); // index into the steps below
  const [open, setOpen] = useState(null); // is the new-boost steps card showing? (null = decide from whether they have bookings)
  const [done, setDone] = useState(null); // after sending: { status } (the "what happens next" card)
  const [type, setType] = useState("");
  const [areaId, setAreaId] = useState("");
  const [days, setDays] = useState(0);
  const [startsOn, setStartsOn] = useState("");
  const [otherDay, setOtherDay] = useState(false);
  const [useFree, setUseFree] = useState(false);
  const [note, setNote] = useState("");
  const [pic, setPic] = useState(null); // { url, preview }
  const [picBusy, setPicBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [ask, setAsk] = useState(null); // the booking being cancelled
  const [copied, setCopied] = useState(false);
  const fileRef = useRef(null);
  const router = useRouter();
  const topRef = useRef(null);
  const hx = useMemo(() => (slug ? { "x-deals-slug": slug } : {}), [slug]);

  const load = useCallback(async () => {
    try {
      setLoadErr(null);
      const res = await fetch("/api/dashboard/boost", { headers: hx, cache: "no-store" });
      if (signedOut(res)) return;
      if (!res.ok) throw new Error();
      setView(await res.json());
    } catch {
      setLoadErr(true);
    }
  }, [hx, slug]);
  useEffect(() => {
    load();
  }, [load]);

  // The words for what the server said (its own messages are in English, so the page uses its own by the answer's code).
  const why = (json) => w[`bstE_${json?.code}`] || (json?.code === "paused" ? w.bstPaused : json?.code === "location" ? w.bstNeedLoc : json?.code === "plan" ? w.bstPlan : null) || w.bstE_gen;
  // fetch() itself failing (no internet) speaks English in the browser's own words.
  const errText = (e, other) => (e instanceof TypeError ? w.bstNoNet : e?.message || other);
  const day = (d) => (d ? new Date(`${d}T12:00:00+05:30`).toLocaleDateString(LOCALE[lang] || "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" }) : "");
  const daysText = (n) => (n === 1 ? w.bstDay1 : fill(w.bstDays, { n }));

  const offers = view?.cfg?.offers;
  const kinds = useMemo(() => ["featured", "banner"].filter((k) => offers?.[k]?.length), [offers]);
  useEffect(() => {
    if (!view) return;
    setStartsOn((v) => v || view.today);
    // Only one kind on offer: nothing to choose, so that step is skipped.
    setType((t) => (t && kinds.includes(t) ? t : kinds.length === 1 ? kinds[0] : ""));
  }, [view, kinds]);

  const areas = useMemo(() => (type ? offers?.[type] || [] : []), [type, offers]);
  const area = areas.find((a) => a.id === areaId) || null;
  const lengths = area ? Object.keys(area.prices).map(Number).sort((a, b) => a - b) : [];
  const list = area && days ? area.prices[days] : null;
  const disc = view?.shop?.discountPct || 0;
  const free = view?.shop?.free || 0;
  const price = list == null ? null : useFree ? 0 : Math.round(list * (1 - disc / 100));
  const maxAhead = view?.cfg?.maxAheadDays ?? 0;
  const maxDay = view ? addDay(view.today, maxAhead) : "";
  const endsOn = startsOn && days ? addDay(startsOn, days - 1) : "";

  const steps = [...(kinds.length > 1 ? ["what"] : []), "where", "when", ...(type === "banner" ? ["picture"] : []), "send"];
  const at = Math.min(step, steps.length - 1);
  const key = steps[at];

  /** The bookings again, quietly: what is on screen stays if this fails. */
  async function reload() {
    const json = await fetch("/api/dashboard/boost", { headers: hx, cache: "no-store" }).then((r) => (r.ok ? r.json() : null), () => null);
    if (json) setView(json);
  }

  /** Keep these products running till `till`, at the prices they have. Answers how many were kept. */
  async function keepTill(ids, till) {
    let done = 0;
    try {
      for (const id of ids) {
        const res = await fetch(`/api/dashboard/deals/${id}`, { method: "PUT", headers: { "Content-Type": "application/json", ...hx }, body: JSON.stringify({ keep: true, endsOn: till }) });
        if (signedOut(res) || !res.ok) break;
        done++;
      }
    } catch {}
    await reload();
    if (done) router.refresh(); // the Products tab must not show the old last days
    return done;
  }

  // What is still missing for the step on screen (and the line that says so).
  const missing = key === "what" ? !type : key === "where" ? !area : key === "when" ? !days || !startsOn : key === "picture" ? !pic : false;
  const missingText = key === "picture" ? w.bstNeedPic : w.bstNeedChoice;

  function go(to) {
    setMsg(null);
    setStep(to);
    // bring the new step into view (the page is long on a small phone)
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  function pickType(k) {
    setType(k);
    setAreaId("");
    setDays(0);
    setPic(null);
  }
  function pickArea(id) {
    setAreaId(id);
    const a = areas.find((x) => x.id === id);
    const ls = a ? Object.keys(a.prices).map(Number).sort((x, y) => x - y) : [];
    setDays((d) => (ls.includes(d) ? d : ls[0] || 0)); // the shortest length is ready chosen (they can change it on the next step)
  }

  /** Signed out meanwhile (a changed password, an old sign-in): go back to the sign-in. */
  function signedOut(res) {
    if (res.status !== 401) return false;
    if (slug) location.reload();
    else location.href = "/app/login";
    return true;
  }

  async function pick(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPicBusy(true);
    setMsg(null);
    try {
      const blob = await bannerBlob(file).catch(() => null);
      if (!blob) throw new Error(w.bstE_upload);
      const fd = new FormData();
      fd.append("file", blob, "banner.jpg");
      const res = await fetch("/api/dashboard/boost/image", { method: "POST", headers: hx, body: fd });
      if (signedOut(res)) return;
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(w.bstE_upload);
      setPic({ url: json.url, preview: URL.createObjectURL(blob) });
    } catch (err) {
      setMsg({ ok: false, text: errText(err, w.bstE_upload) });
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
      if (signedOut(res)) return;
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(why(json));
      setView(json);
      const made = json.boosts?.find((b) => b.id === json.id);
      setDone({ status: made?.status || "requested" });
      setOpen(false);
      setStep(0);
      setPic(null);
      setUseFree(false);
      setNote("");
      setOtherDay(false);
      setStartsOn(json.today);
      requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      setMsg({ ok: false, text: errText(e, w.bstE_gen) });
      reload(); // the request may have arrived although its answer was lost: then it is in the list below
    } finally {
      setBusy(false);
    }
  }

  async function cancel(id) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/dashboard/boost/${id}`, { method: "DELETE", headers: hx });
      if (signedOut(res)) return;
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(why(json));
      setView(json);
      setAsk(null);
    } catch (e) {
      setMsg({ ok: false, text: errText(e, w.bstE_gen) });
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

  if (loadErr)
    return (
      <div className={`${card} space-y-3 text-sm text-red-800`} role="alert">
        <p>{w.bstLoadFail}</p>
        <button type="button" onClick={load} className={btnSecondary}>{w.bstRetry}</button>
      </div>
    );
  if (!view) return <p className={`${card} text-sm text-stone-600`}>…</p>;

  const reasonText = view.reason === "paused" ? w.bstPaused : view.reason === "location" ? w.bstNeedLoc : view.reason === "plan" ? w.bstPlan : null;
  const noProducts = !view.reason && view.products === 0; // nothing on show: a boost would have nothing to show
  const canOrder = !view.reason && kinds.length > 0 && !noProducts;
  const pay = view.cfg.pay;
  const showSteps = canOrder && !done && (open ?? !view.boosts.length);
  const tomorrow = addDay(view.today, 1);
  const startChoice = startsOn === view.today && !otherDay ? "today" : startsOn === tomorrow && !otherDay ? "tomorrow" : "other";
  // Bookings that need the owner (to pay) come first.
  const mine = [...view.boosts].sort((a, b) => Number(b.state === "approved" && b.price > 0) - Number(a.state === "approved" && a.price > 0));

  const cover = view.cover && { ...view.cover, w, lang, today: view.today, onKeep: keepTill, addHref: slug ? `/deals/${slug}` : "/app/dashboard/deals" };
  const optionCard = (selected) => `w-full rounded-2xl px-4 py-3.5 text-left ring-2 transition ${selected ? "bg-sky-50 ring-sky-600" : "bg-white ring-stone-200 hover:ring-stone-400"}`;
  const tick = (selected) => <span className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${selected ? "bg-sky-600 text-white" : "bg-stone-200 text-transparent"}`} aria-hidden="true">✓</span>;
  const lowest = (k) => Math.min(...(offers?.[k] || []).flatMap((a) => Object.values(a.prices)));

  return (
    <div className="space-y-5" data-testid="boost-screen">
      <section className={`${card} space-y-3`}>
        <h2 className="text-lg font-bold">{w.bstTitle}</h2>
        <p className="text-sm text-stone-700">{w.bstIntro}</p>
        {!reasonText && kinds.length > 0 && !noProducts && (
          <div className="space-y-2">
            <p className="text-xs font-semibold tracking-wide text-stone-500 uppercase">{w.bstFlowTitle}</p>
            <Flow w={w} now={done ? (done.status === "requested" ? 2 : 3) : 0} />
          </div>
        )}
        {reasonText && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200" role="status">{reasonText}</p>}
        {noProducts && kinds.length > 0 && (
          <div className="space-y-3 rounded-2xl bg-amber-50 px-4 py-3 ring-1 ring-amber-200" role="status" data-testid="boost-noproducts">
            <p className="text-sm font-medium text-amber-950">{w.bstNoProducts}</p>
            <a href={slug ? `/deals/${slug}` : "/app/dashboard/deals"} className={`${btnPrimary} !inline-flex`} data-testid="boost-go-products">{w.bstGoProducts}</a>
          </div>
        )}
        {!reasonText && !kinds.length && <p className="rounded-xl bg-stone-100 px-3 py-2 text-sm text-stone-700">{w.bstNone}</p>}
        {canOrder && !showSteps && !done && (
          <button type="button" onClick={() => { setOpen(true); go(0); }} className={`${btnPrimary} w-full ${bigBtn}`} data-testid="boost-new">
            🚀 {w.bstStartNew}
          </button>
        )}
      </section>

      <div ref={topRef} className="scroll-mt-20" />

      {done && (
        <section className={`${card} space-y-3 ring-2 ring-emerald-300`} role="status" data-testid="boost-done">
          <h3 className="text-lg font-bold text-emerald-900">✅ {w.bstDoneTitle}</h3>
          <p className="text-sm text-stone-800">{done.status === "paid" ? w.bstSentLive : done.status === "approved" ? w.bstSentPay : w.bstSent}</p>
          <button type="button" onClick={() => { setDone(null); pickType(kinds.length === 1 ? kinds[0] : ""); setOpen(true); go(0); }} className={`${btnSecondary} w-full ${bigBtn}`} data-testid="boost-another">
            {w.bstMakeAnother}
          </button>
        </section>
      )}

      {showSteps && (
        <section className={`${card} space-y-4`} data-testid="boost-steps">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-sky-900" data-testid="boost-step">{fill(w.bstStepOf, { n: at + 1, m: steps.length })}</p>
              {view.boosts.length > 0 && at === 0 && (
                <button type="button" onClick={() => setOpen(false)} className="text-sm font-medium text-stone-600 underline" data-testid="boost-close">{w.bstClose}</button>
              )}
            </div>
            <div className="flex gap-1.5" aria-hidden="true">
              {steps.map((s, i) => <span key={s} className={`h-2 flex-1 rounded-full ${i <= at ? "bg-sky-600" : "bg-stone-200"}`} />)}
            </div>
          </div>

          {key === "what" && (
            <div className="space-y-3">
              <h3 className="text-xl font-bold">{w.bstWhat}</h3>
              {kinds.map((k) => (
                <button key={k} type="button" onClick={() => pickType(k)} aria-pressed={type === k} data-testid={`boost-type-${k}`} className={optionCard(type === k)}>
                  <span className="flex items-start gap-3">
                    <span className="text-2xl" aria-hidden="true">{k === "featured" ? "⭐" : "🖼"}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-bold">{k === "featured" ? w.bstFeatured : w.bstBanner}</span>
                      <span className="block text-sm text-stone-700">{k === "featured" ? w.bstFeaturedHint : w.bstBannerHint}</span>
                      <span className="mt-1 block text-sm font-semibold text-sky-900">{fill(w.bstFrom, { a: inr(lowest(k)) })}</span>
                    </span>
                    {tick(type === k)}
                  </span>
                </button>
              ))}
            </div>
          )}

          {key === "where" && (
            <div className="space-y-3">
              <h3 className="text-xl font-bold">{w.bstWhere}</h3>
              {areas.map((a) => (
                <button key={a.id} type="button" onClick={() => pickArea(a.id)} aria-pressed={areaId === a.id} data-testid={`boost-area-${a.id}`} className={optionCard(areaId === a.id)}>
                  <span className="flex items-center gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block text-base font-bold">{a.label}</span>
                      <span className="block text-sm text-stone-700">{a.km == null ? w.bstAreaAll : fill(w.bstAreaNear, { km: a.km })}</span>
                    </span>
                    {tick(areaId === a.id)}
                  </span>
                </button>
              ))}
              {areas.some((a) => a.km != null) && <p className="text-sm text-stone-600" data-testid="boost-area-hint">{w.bstAreaHint}</p>}
            </div>
          )}

          {key === "when" && area && (
            <div className="space-y-5">
              <h3 className="text-xl font-bold">{w.bstWhenTitle}</h3>
              <div className="space-y-2">
                <p className="text-sm font-semibold">{w.bstLength}</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {lengths.map((n) => (
                    <button key={n} type="button" onClick={() => setDays(n)} aria-pressed={days === n} data-testid={`boost-days-${n}`} className={`rounded-2xl px-3 py-3 text-center ring-2 ${days === n ? "bg-sky-50 ring-sky-600" : "bg-white ring-stone-200 hover:ring-stone-400"}`}>
                      <span className="block text-base font-bold">{daysText(n)}</span>
                      <span className="block text-sm font-semibold text-stone-700">{inr(area.prices[n])}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-semibold">{w.bstStart}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => { setStartsOn(view.today); setOtherDay(false); }} aria-pressed={startChoice === "today"} data-testid="boost-start-today" className={`rounded-xl px-4 py-2.5 text-sm font-semibold ring-2 ${startChoice === "today" ? "bg-sky-50 ring-sky-600" : "bg-white ring-stone-200"}`}>{w.bstToday}</button>
                  {maxAhead >= 1 && (
                    <button type="button" onClick={() => { setStartsOn(tomorrow); setOtherDay(false); }} aria-pressed={startChoice === "tomorrow"} data-testid="boost-start-tomorrow" className={`rounded-xl px-4 py-2.5 text-sm font-semibold ring-2 ${startChoice === "tomorrow" ? "bg-sky-50 ring-sky-600" : "bg-white ring-stone-200"}`}>{w.bstTomorrow}</button>
                  )}
                  {maxAhead >= 2 && (
                    <button type="button" onClick={() => setOtherDay(true)} aria-pressed={startChoice === "other"} data-testid="boost-start-other" className={`rounded-xl px-4 py-2.5 text-sm font-semibold ring-2 ${startChoice === "other" ? "bg-sky-50 ring-sky-600" : "bg-white ring-stone-200"}`}>{w.bstOtherDay}</button>
                  )}
                </div>
                {startChoice === "other" && (
                  <input type="date" value={startsOn} min={view.today} max={maxDay} onChange={(e) => setStartsOn(e.target.value)} className="block w-full max-w-xs rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base" aria-label={w.bstStart} data-testid="boost-start" />
                )}
                {endsOn && <p className="text-sm text-stone-700" data-testid="boost-runs">{fill(w.bstRuns, { a: day(startsOn), b: day(endsOn) })}</p>}
              </div>
            </div>
          )}

          {key === "picture" && (
            <div className="space-y-3">
              <h3 className="text-xl font-bold">{w.bstPicture}</h3>
              <p className="text-sm text-stone-700">{w.bstPictureHint}</p>
              <button type="button" disabled={picBusy} onClick={() => fileRef.current?.click()} className="block w-full overflow-hidden rounded-2xl border-2 border-dashed border-stone-300 bg-stone-50 hover:border-stone-500" aria-label={pic ? w.bstChangePicture : w.bstPickPicture}>
                {pic ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={pic.preview} alt="" className="aspect-[2/1] w-full object-cover" data-testid="boost-preview" />
                ) : (
                  <span className="grid aspect-[2/1] w-full place-items-center text-base font-semibold text-stone-600">{picBusy ? w.bstUploading : `📷 ${w.bstPickPicture}`}</span>
                )}
              </button>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} className="sr-only" data-testid="boost-file" />
              {pic && (
                <button type="button" disabled={picBusy} onClick={() => fileRef.current?.click()} className={btnSecondary}>
                  {picBusy ? w.bstUploading : w.bstChangePicture}
                </button>
              )}
            </div>
          )}

          {key === "send" && (
            <div className="space-y-4">
              <h3 className="text-xl font-bold">{w.bstCheckTitle}</h3>
              <dl className="divide-y divide-stone-100 rounded-2xl bg-stone-50 px-4 ring-1 ring-stone-200" data-testid="boost-summary">
                {[
                  [w.bstLblWhat, `${type === "featured" ? "⭐ " : "🖼 "}${type === "featured" ? w.bstFeatured : w.bstBanner}`],
                  [w.bstLblWhere, area?.label],
                  [w.bstLblWhen, `${daysText(days)} · ${fill(w.bstDates, { a: day(startsOn), b: day(endsOn) })}`],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-start justify-between gap-4 py-2.5 text-sm">
                    <dt className="text-stone-600">{label}</dt>
                    <dd className="text-right font-semibold">{value}</dd>
                  </div>
                ))}
                {type === "banner" && pic && (
                  <div className="flex items-center justify-between gap-4 py-2.5 text-sm">
                    <dt className="text-stone-600">{w.bstLblPicture}</dt>
                    <dd>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={pic.preview} alt="" className="aspect-[2/1] w-28 rounded-lg object-cover ring-1 ring-stone-200" />
                    </dd>
                  </div>
                )}
              </dl>

              {free > 0 && (
                <label className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm font-medium text-emerald-950 ring-1 ring-emerald-200">
                  <input type="checkbox" checked={useFree} onChange={(e) => setUseFree(e.target.checked)} className="size-5" data-testid="boost-free" />
                  {fill(w.bstFree, { n: free })}
                </label>
              )}

              {type === "featured" ? (
                <ul className="space-y-1.5 rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-950 ring-1 ring-sky-200" data-testid="boost-rules">
                  <li>✓ {fill(w.bstCovRuleKeep, { d: day(endsOn) })}</li>
                  <li>✓ {w.bstCovRuleOne}</li>
                  <li>✓ {w.bstCovRuleStop}</li>
                  {view.cover?.price > 0 && holdDays(view.cover.products, endsOn) > 0 && (
                    <li className="font-bold" data-testid="boost-rules-cost">
                      {fill(w.bstCovCost, { d: holdDays(view.cover.products, endsOn), p: fmtRs(Math.round(view.cover.price * 100)), a: fmtRs(Math.round(holdDays(view.cover.products, endsOn) * view.cover.price * 100)) })}
                    </li>
                  )}
                </ul>
              ) : (
                cover && <BoostCover {...cover} boost={{ type, startsOn, endsOn }} />
              )}

              <div className="rounded-2xl bg-white px-4 py-3 text-center ring-2 ring-sky-300" data-testid="boost-price">
                <p className="text-sm text-stone-600">{w.bstPrice}</p>
                <p className="text-3xl font-extrabold">{price === 0 ? w.bstFreeBoost : inr(price)}</p>
                {!useFree && disc > 0 && <p className="text-xs text-emerald-800">{fill(w.bstListPrice, { a: inr(list) })} · {fill(w.bstOffPct, { p: disc })}</p>}
              </div>

              <label className="block text-sm font-semibold">
                {w.bstNote}
                <input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className="mt-1 block w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base" />
              </label>
              <p className="text-sm text-stone-600">{view.cfg.approval ? w.bstNoCharge : w.bstNoChargeAuto}</p>
            </div>
          )}

          {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`} data-testid="boost-msg">{msg.text}</p>}
          {missing && <p className="text-sm text-stone-500" data-testid="boost-missing">{missingText}</p>}

          <div className="flex items-center gap-3">
            {at > 0 && (
              <button type="button" onClick={() => go(at - 1)} className={`${btnSecondary} ${bigBtn}`} data-testid="boost-back">
                ‹ {w.bstBack}
              </button>
            )}
            {key !== "send" ? (
              <button type="button" onClick={() => go(at + 1)} disabled={missing || picBusy} className={`${btnPrimary} flex-1 ${bigBtn}`} data-testid="boost-next">
                {w.bstNext} ›
              </button>
            ) : (
              <button type="button" onClick={send} disabled={busy || price == null} className={`${btnPrimary} flex-1 ${bigBtn}`} data-testid="boost-send">
                {busy ? w.bstSending : w.bstSend}
              </button>
            )}
          </div>
        </section>
      )}

      {!showSteps && msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`} data-testid="boost-msg">{msg.text}</p>}

      <section className="space-y-3">
        <h2 className="text-lg font-bold">{w.bstMine}</h2>
        {!view.boosts.length && <p className={`${card} text-sm text-stone-600`}>{w.bstNoneYet}</p>}
        {mine.map((b) => {
          const needsPay = b.state === "approved" && b.price > 0;
          // Nobody checked it in time (it was never approved, so nobody could pay): say that, not "not paid".
          const said = b.freeBack || (b.state === "lapsed" && b.status === "requested") ? "lapsedAsk" : b.state;
          return (
            <article key={b.id} className={`${card} space-y-3 ${needsPay ? "ring-2 ring-sky-400" : ""}`} data-testid="boost-item" data-state={b.state}>
              <div className="flex flex-wrap items-center gap-2">
                <p className="min-w-0 flex-1 text-base font-bold">{b.type === "featured" ? "⭐ " : "🖼 "}{b.type === "featured" ? w.bstFeatured : w.bstBanner}</p>
                <span className={`rounded-full px-2.5 py-1 text-xs font-bold ring-1 ${TONE[b.state] || TONE.ended}`}>{fill(w[`bstS_${said}`] || b.state, { d: day(b.startsOn) })}</span>
              </div>
              <p className="text-sm font-medium text-stone-800">{fill(w[`bstH_${said}`] || "", { a: inr(b.price), d: day(b.startsOn) })}</p>
              {b.freeBack && <p className="text-sm font-medium text-emerald-800">{w.bstFreeBack}</p>}
              <Track b={b} w={w} />
              {b.type === "featured" && ["requested", "approved"].includes(b.state) && <p className="text-sm text-stone-700">{fill(w.bstCovRuleKeep, { d: day(b.endsOn) })} {w.bstCovRuleOne}</p>}
              {b.type === "featured" && ["scheduled", "live"].includes(b.state) && <p className="rounded-xl bg-sky-50 px-3 py-2 text-sm font-medium text-sky-950 ring-1 ring-sky-200" data-testid="boost-hold">🔒 {fill(w.bstCovHold, { d: day(b.endsOn) })}</p>}
              {cover && (b.type === "banner" ? ["requested", "approved", "scheduled", "live"] : ["scheduled", "live"]).includes(b.state) && <BoostCover {...cover} boost={b} />}
              <p className="text-sm text-stone-700">{b.areaLabel} · {daysText(b.days)} · {fill(w.bstDates, { a: day(b.startsOn), b: day(b.endsOn) })}</p>
              <p className="text-sm font-semibold">{b.price === 0 ? w.bstFreeBoost : inr(b.price)} <span className="text-xs font-normal text-stone-500">· {fill(w.bstReq, { id: b.id.slice(-6).toUpperCase() })}</span></p>
              {b.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={b.image} alt="" loading="lazy" className="aspect-[2/1] w-full max-w-xs rounded-lg object-cover ring-1 ring-stone-200" />
              )}
              {(b.state === "rejected" || b.state === "cancelled") && b.adminNote && <p className="text-sm text-stone-700">{fill(w.bstWhy, { r: b.adminNote })}</p>}

              {needsPay && (
                <div className="space-y-3 rounded-2xl bg-sky-50 px-4 py-3 ring-1 ring-sky-200" data-testid="boost-pay">
                  <h3 className="font-bold text-sky-950">{w.bstPayTitle}</h3>
                  <ol className="space-y-3 text-sm text-stone-800">
                    <li className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-sky-600 text-xs font-bold text-white">1</span><span>{w.bstPay1}</span></li>
                    <li className="flex gap-3">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-sky-600 text-xs font-bold text-white">2</span>
                      <span className="min-w-0 flex-1 space-y-2">
                        <span className="block">{fill(w.bstPay2, { a: inr(b.price) })}</span>
                        {pay.upi && (
                          <span className="flex flex-wrap items-center gap-2">
                            <code className="rounded-lg bg-white px-3 py-2 text-base font-bold break-all ring-1 ring-sky-200">{pay.upi}</code>
                            <button type="button" onClick={() => copyUpi(pay.upi)} className={btnSecondary}>{copied ? w.bstPayCopied : w.bstPayCopy}</button>
                          </span>
                        )}
                        {pay.name && <span className="block text-stone-700">{fill(w.bstPayName, { n: pay.name })}</span>}
                        {pay.note && <span className="block text-stone-700">{pay.note}</span>}
                      </span>
                    </li>
                    <li className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-sky-600 text-xs font-bold text-white">3</span><span>{w.bstPay3} <b>{fill(w.bstReq, { id: b.id.slice(-6).toUpperCase() })}</b></span></li>
                  </ol>
                  {view.cfg.phone && <a href={`tel:${view.cfg.phone.replace(/[^\d+]/g, "")}`} className={`${btnSecondary} !inline-flex`}>📞 {w.bstCall}: {view.cfg.phone}</a>}
                </div>
              )}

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
          );
        })}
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
