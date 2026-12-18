"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { fmtNum } from "@/lib/format";
import { tr } from "@/lib/ownerLang";
import Speak from "./Speak";
import { WheelPreview } from "./WheelCard";
import { useBackLayers } from "./useBackLayers";
import { localTemplate, OFFER_TEMPLATES, offerCodeWord } from "@/lib/offerTemplates";
import { SAMPLE_PRIZES, WHEEL } from "@/lib/wheelCore";
import OfferCard from "./OfferCard";
import ShopHeader from "./ShopHeader";
import { btnPrimary, btnSecondary, card } from "./ui";
import { cleanSocialUrl } from "@/lib/socialLinks";

// The banner editor is big, so it is only fetched when the owner opens it (and warmed up as they reach for the button).
const loadBannerEditor = () => import("./BannerEditor");
const BannerEditor = dynamic(loadBannerEditor, {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950 text-sm text-white" role="status">
      Opening the banner editor…
    </div>
  ),
});

// Emoji tabs for offers, grouped so owners find the right one fast.
const EMOJI_GROUPS = [
  { label: "🎉 Celebrate", items: ["🎉", "🎊", "🥳", "✨", "🎁", "🎈", "🎀", "🏆", "🥇", "🎯", "🎶", "💐"] },
  { label: "🍬 Food", items: ["🍬", "🍭", "🍫", "🍩", "🍰", "🧁", "🎂", "🍦", "🥛", "☕", "🍵", "🥤", "🍕", "🍔", "🍟", "🌮", "🍛", "🍜", "🍱", "🥗", "🍎", "🥭", "🍓", "🍉"] },
  { label: "🔥 Deals", items: ["🔥", "💥", "⭐", "🌟", "💯", "🏷️", "💰", "💸", "🛍️", "🛒", "🆕", "🆓", "➕", "✅", "👉", "📣"] },
  { label: "🪔 Festivals", items: ["🪔", "🎆", "🎇", "🌸", "🕉️", "🪷", "🎄", "🎅", "🌙", "⭐", "🇮🇳", "🪁", "🌈", "🥁", "🎑", "🧨"] },
  { label: "⏰ Time", items: ["⏰", "⌛", "⏳", "📅", "🗓️", "☀️", "🌅", "🌙", "🕔", "🚀", "⚡", "🔔"] },
  { label: "😍 Love", items: ["😍", "🤩", "😋", "🥰", "❤️", "💛", "💚", "👍", "🙏", "👌", "🤝", "😊"] },
  { label: "🛍️ Shops", items: ["💇‍♀️", "💅", "💄", "👗", "👟", "👜", "💍", "📱", "💻", "📚", "✏️", "💊", "🦷", "🏋️", "🚗", "🐶"] },
];
const MAX = 200;
const initials = (name) => {
  const w = String(name || "").trim().split(/\s+/);
  return (w.length > 1 ? w[0][0] + w[1][0] : w[0].slice(0, 2)).toUpperCase();
};

/** Write an offer, see how the notification will look, and send it to all followers. */
/** Shrink a phone photo in the browser (max 1280 px, JPEG) so it uploads fast even on mobile data. */
async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("That file isn’t a photo we can read"));
      i.src = url;
    });
    const scale = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function OfferComposer({ shopSlug, shopName, logoUrl, mapsUrl, phone, instagramUrl, facebookUrl, followers, used, limit, disabled, initialText = "", canUploadPhoto = false, showBrand = true, wheelEnabled = false, packs = [], lang = "en" }) {
  const t = tr(lang);
  const [step, setStep] = useState(1);
  const [showEmoji, setShowEmoji] = useState(false);
  const router = useRouter();
  const [text, setText] = useState(initialText);
  const [imageUrl, setImageUrl] = useState(null);
  const [uploading, setUploading] = useState(false);
  // A counter code is only used when the owner switches it on and types one (or taps "Suggest").
  const [withCode, setWithCode] = useState(false);
  const [codeTyped, setCodeTyped] = useState("");
  const digits = useRef(String(Math.floor(1000 + Math.random() * 9000)));
  const code = codeTyped.trim();
  const codeOk = /^[A-Z0-9-]{3,20}$/.test(code);
  const activeCode = withCode && codeOk ? code : "";
  const [endsOn, setEndsOn] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [group, setGroup] = useState(0);
  const [previewing, setPreviewing] = useState(false);
  const [posterOpen, setPosterOpen] = useState(false);
  // Spin & Win (premium): off unless the owner switches it on for this offer.
  const [wheelOn, setWheelOn] = useState(false);
  const [prizes, setPrizes] = useState(SAMPLE_PRIZES.map((p) => ({ ...p })));
  const [useDays, setUseDays] = useState(String(WHEEL.defaultDays));
  const [codeMode, setCodeMode] = useState("auto"); // what a winner is shown: auto | none | own
  const [ownCode, setOwnCode] = useState("");

  // While the preview is open, the page behind it doesn't scroll (so the phone's
  // address bar doesn't resize and uncover it).
  useEffect(() => {
    if (!previewing) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [previewing]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { type, text }
  const left = limit - used;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

  async function send() {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/dashboard/offers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, endsOn: endsOn || undefined, imageUrl: imageUrl || undefined, code: activeCode || undefined, linkUrl: linkUrl.trim() || undefined, wheel: wheelEnabled && wheelOn ? { prizes, useDays: Number(useDays), codeMode, ownCode } : undefined }),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy(false);
    setConfirming(false);
    if (!res?.ok) return setMsg({ type: "error", text: json?.error || "Couldn’t send. Please try again." });
    setMsg({ type: "ok", text: t.sentOk.replace("{n}", fmtNum(json.offer.sentTo)) });
    setText("");
    setEndsOn("");
    setLinkUrl("");
    setImageUrl(null);
    setCodeTyped("");
    setWithCode(false);
    setWheelOn(false);
    setStep(1);
    digits.current = String(Math.floor(1000 + Math.random() * 9000));
    router.refresh();
  }

  // Delete a photo that won't be used from storage straight away.
  function discardPhoto(url) {
    if (!url) return;
    fetch("/api/dashboard/offers/image", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    }).catch(() => {});
  }

  async function pickPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const previous = imageUrl;
    setUploading(true);
    setMsg(null);
    try {
      const small = await shrinkPhoto(file);
      const body = new FormData();
      body.append("file", new File([small], "offer.jpg", { type: "image/jpeg" }));
      const res = await fetch("/api/dashboard/offers/image", { method: "POST", body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t upload the photo");
      setImageUrl(json.url);
      discardPhoto(previous); // replaced
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setUploading(false);
    }
  }

  const big = "rounded-2xl py-4 text-lg font-bold";
  // The phone's Back button goes back a step, or closes the preview / poster, instead of leaving the page.
  useBackLayers(step - 1 + (previewing ? 1 : 0) + (posterOpen ? 1 : 0), () => {
    if (previewing) setPreviewing(false);
    else if (posterOpen) setPosterOpen(false);
    else setStep((n) => Math.max(1, n - 1));
  });
  const canNext = text.trim().length >= 3;
  const stepBtn = (n, icon, label) => (
    <button key={n} type="button" onClick={() => (n === 1 || canNext) && setStep(n)} aria-current={step === n ? "step" : undefined} className={`flex flex-1 flex-col items-center gap-1 rounded-2xl px-1 py-2.5 text-center ${step === n ? "bg-ink text-white" : "bg-stone-100 text-stone-700"}`}>
      <span className="text-2xl" aria-hidden="true">{icon}</span>
      <span className="text-[13px] leading-tight font-semibold">{n}. {label}</span>
    </button>
  );
  const nextBtn = `w-full ${big} bg-ink text-white disabled:opacity-40`;
  const backBtn = `${big} bg-stone-100 px-6 text-stone-800`;

  return (
    <section className={`${card} space-y-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-bold">🎁 {t.sendOffer}</h2>
        <span className={`text-sm ${left > 0 ? "text-muted" : "font-semibold text-red-700"}`}>
          {used}/{limit} {t.usedOf}
        </span>
      </div>

      <div className="flex gap-2" role="group" aria-label="Steps">
        {stepBtn(1, "✍️", t.step1)}
        {stepBtn(2, "📷", t.step2)}
        {stepBtn(3, "🔔", t.step3)}
      </div>

      {msg && <p className={`rounded-2xl p-3 text-base font-medium ${msg.type === "error" ? "bg-red-50 text-red-700" : "bg-emerald-50 text-emerald-800"}`} role="status">{msg.text}</p>}

      {step === 1 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-lg font-bold">✍️ {t.step1}</p>
            <Speak text={`${t.step1}. ${t.readyMade}.`} lang={lang} label={t.listen} />
          </div>
          <div>
            <p className="text-sm font-medium text-muted">{t.readyMade}</p>
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {OFFER_TEMPLATES.map((x) => localTemplate(x, lang)).sort((a, b) => Number(b.local) - Number(a.local)).map((o) => (
                <button key={o.id} type="button" disabled={disabled} onClick={() => setText(o.text)} className="shrink-0 rounded-2xl bg-amber-50 px-4 py-3 text-base font-semibold whitespace-nowrap text-amber-950 ring-1 ring-amber-200 active:scale-[0.98] disabled:opacity-40">
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="sr-only">{t.step1}</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, MAX))}
              rows={4}
              placeholder={t.writeHere}
              className="w-full rounded-2xl border-2 border-stone-300 bg-white px-4 py-3 text-lg outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
              disabled={disabled}
            />
            <span className="mt-1 block text-right text-xs text-muted tabular-nums">
              {text.length}/{MAX}
            </span>
          </label>
          <button type="button" onClick={() => setShowEmoji((v) => !v)} className="rounded-full bg-stone-100 px-4 py-2.5 text-base font-semibold text-stone-800">
            {showEmoji ? t.hideEmoji : t.addEmoji}
          </button>
          {showEmoji && (
            <div>
      <div className="rounded-xl ring-1 ring-stone-200">
        <div className="flex gap-1 overflow-x-auto border-b border-stone-100 p-1.5" role="tablist" aria-label="Emoji groups">
          {EMOJI_GROUPS.map((g, i) => (
            <button
              key={g.label}
              type="button"
              role="tab"
              aria-selected={group === i}
              onClick={() => setGroup(i)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs whitespace-nowrap ${group === i ? "bg-stone-900 font-semibold text-white" : "text-stone-600 hover:bg-stone-100"}`}
            >
              {g.label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-8 gap-0.5 p-1.5 sm:grid-cols-12">
          {EMOJI_GROUPS[group].items.map((e, i) => (
            <button
              key={`${e}-${i}`}
              type="button"
              disabled={disabled}
              onClick={() => setText((t) => (t + e).slice(0, MAX))}
              className="rounded-lg py-1.5 text-xl leading-none hover:bg-stone-100 disabled:opacity-40"
              aria-label={`Add ${e}`}
            >
              {e}
            </button>
          ))}
        </div>
      </div>
            </div>
          )}
          <button type="button" onClick={() => setStep(2)} disabled={!canNext} className={nextBtn}>
            {canNext ? `${t.next}  ›` : t.needText}
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <p className="text-lg font-bold">
            📷 {t.step2} <span className="text-sm font-normal text-muted">({t.optional})</span>
          </p>
          <div className="rounded-2xl bg-stone-50 p-4 ring-1 ring-stone-200">
            <p className="line-clamp-3 text-base">{text}</p>
          </div>
          {imageUrl ? (
            <div className="flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imageUrl} alt="" className="size-28 rounded-2xl object-cover ring-1 ring-stone-200" />
              <button type="button" onClick={() => { discardPhoto(imageUrl); setImageUrl(null); }} className="rounded-full bg-stone-100 px-4 py-2.5 text-base font-semibold text-red-700">
                ✕ {t.removePhoto}
              </button>
            </div>
          ) : canUploadPhoto ? (
            <label className={`flex cursor-pointer items-center justify-center gap-3 rounded-2xl bg-sky-50 py-5 text-lg font-bold text-sky-950 ring-1 ring-sky-200 ${disabled || uploading ? "pointer-events-none opacity-50" : ""}`}>
              <span className="text-3xl" aria-hidden="true">📷</span>
              {uploading ? t.uploading : t.addPhoto}
              <input type="file" accept="image/*" onChange={pickPhoto} className="hidden" disabled={disabled || uploading} />
            </label>
          ) : null}
          <button type="button" onClick={() => setPosterOpen(true)} onPointerEnter={loadBannerEditor} onTouchStart={loadBannerEditor} onFocus={loadBannerEditor} disabled={!canNext} className="flex w-full items-center justify-center gap-3 rounded-2xl bg-violet-50 py-5 text-lg font-bold text-violet-950 ring-1 ring-violet-200 disabled:opacity-40">
            <span className="text-3xl" aria-hidden="true">🖼</span>
            {t.makePoster}
          </button>
          <div className="flex gap-3">
            <button type="button" onClick={() => setStep(1)} className={backBtn}>
              ‹ {t.back}
            </button>
            <button type="button" onClick={() => setStep(3)} className={`flex-1 ${big} bg-ink text-white`}>
              {imageUrl ? t.next : t.skip} ›
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-lg font-bold">🔔 {t.step3}</p>
            <Speak text={`${t.step3}. ${t.sendTo} ${followers} ${t.people}.`} lang={lang} label={t.listen} />
          </div>
          {/* How the notification will look on a phone. */}
          <div className="flex items-start gap-3 rounded-2xl bg-stone-100 p-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white text-sm font-bold text-brand-700">{initials(shopName)}</span>
            <span className="min-w-0 text-base">
              <span className="block font-semibold">{shopName}</span>
              <span className="block break-words text-stone-700">{text}</span>
            </span>
            {imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageUrl} alt="" className="size-14 shrink-0 rounded-lg object-cover" />
            )}
          </div>
          <p className="text-center text-lg">
            👥 {t.sendTo} <b className="text-2xl">{fmtNum(followers)}</b> {t.people}
          </p>

              {wheelEnabled && (
        <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-amber-100/60 p-4 ring-1 ring-amber-200">
          <label className="flex items-start gap-3">
            <input type="checkbox" checked={wheelOn} onChange={(e) => setWheelOn(e.target.checked)} disabled={disabled} className="mt-1 size-4 accent-stone-900" />
            <span>
              <span className="text-sm font-semibold">🎡 Add Spin &amp; Win to this offer <span className="ml-1 rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-bold tracking-wide text-amber-900 uppercase">Premium</span></span>
              <span className="block text-xs text-muted">Followers who scan your poster get one free spin and win a discount. Optional, offer by offer.</span>
            </span>
          </label>
          {wheelOn && (
            <div className="mt-4 space-y-3">
              <div className="rounded-xl bg-white/80 p-3 text-sm ring-1 ring-amber-200">
                <p className="font-semibold">{t.whereTitle}</p>
                <ul className="mt-1.5 space-y-1 text-stone-700">
                  <li>{t.where1}</li>
                  <li>{t.where2}</li>
                  <li>{t.where3}</li>
                </ul>
                <p className="mt-2 text-xs text-muted">{t.qrTip}</p>
                {text.includes("🎡") ? (
                  <p className="mt-2 text-sm font-medium text-emerald-700">{t.lineAdded}</p>
                ) : (
                  <button type="button" onClick={() => setText((x) => `${x.trim()}${x.trim() ? "\n" : ""}${t.wheelLine}`.slice(0, MAX))} className="mt-2 rounded-xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-950 ring-1 ring-amber-300">
                    ➕ {t.addLine}
                  </button>
                )}
              </div>
              <WheelPreview prizes={prizes} shopName={shopName} useDays={Number(useDays) || 7} codeMode={codeMode} ownCode={ownCode.trim().toUpperCase()} />
              {prizes.map((p, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input value={p.label} maxLength={WHEEL.maxLabel} onChange={(e) => setPrizes((all) => all.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="e.g. 10% off" aria-label={`Prize ${i + 1}`} className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm" />
                  <input value={p.count} inputMode="numeric" onChange={(e) => setPrizes((all) => all.map((x, j) => (j === i ? { ...x, count: e.target.value.replace(/\D/g, "").slice(0, 3) } : x)))} aria-label={`How many “${p.label || "prize"}” to give away`} className="w-16 rounded-lg border border-stone-300 bg-white px-2 py-2 text-center text-sm" />
                  <span className="text-xs text-muted">to give</span>
                  {prizes.length > WHEEL.minPrizes && (
                    <button type="button" onClick={() => setPrizes((all) => all.filter((_, j) => j !== i))} className="text-stone-500 hover:text-red-700" aria-label={`Remove prize ${i + 1}`}>
                      ✕
                    </button>
                  )}
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                {prizes.length < WHEEL.maxPrizes && (
                  <button type="button" onClick={() => setPrizes((all) => [...all, { label: "", count: 10 }])} className="text-sm font-medium text-brand-700 underline">
                    + Add a prize
                  </button>
                )}
                <label className="ml-auto flex items-center gap-2 text-sm">
                  Valid for
                  <input value={useDays} inputMode="numeric" onChange={(e) => setUseDays(e.target.value.replace(/\D/g, "").slice(0, 2))} aria-label="Days the prize can be used" className="w-14 rounded-lg border border-stone-300 bg-white px-2 py-1.5 text-center text-sm" />
                  days
                </label>
              </div>
              <fieldset className="space-y-2 rounded-xl bg-white/70 p-3 ring-1 ring-amber-200">
                <legend className="px-1 text-sm font-semibold">What does the winner show you?</legend>
                {[
                  ["auto", "A different code for each winner", "You can check and mark each code under Prizes."],
                  ["none", "No code", "The winner just shows the screen."],
                  ["own", "My own code", "Every winner sees the same code you choose."],
                ].map(([id, label, hint]) => (
                  <label key={id} className="flex items-start gap-3">
                    <input type="radio" name="wheel-code-mode" checked={codeMode === id} onChange={() => setCodeMode(id)} className="mt-1 size-5 accent-stone-900" />
                    <span>
                      <span className="block text-sm font-medium">{label}</span>
                      <span className="block text-xs text-muted">{hint}</span>
                    </span>
                  </label>
                ))}
                {codeMode === "own" && (
                  <input value={ownCode} onChange={(e) => setOwnCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20))} placeholder="e.g. SPIN10" aria-label="Your own prize code" className="w-44 rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-sm tracking-wider uppercase" />
                )}
              </fieldset>
              <p className="text-xs text-muted">Every spin wins one of these, so each person gets a discount. When a prize runs out it stops being given.</p>
            </div>
          )}
        </div>
      )}


          <details className="group rounded-2xl ring-1 ring-stone-200">
            <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
              <span className="text-2xl" aria-hidden="true">⚙️</span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold">{t.morePrefix}</span>
                <span className="block text-xs text-muted">{t.moreHint}</span>
              </span>
              <span className="text-xl text-stone-400 group-open:rotate-90" aria-hidden="true">›</span>
            </summary>
            <div className="space-y-4 border-t border-stone-100 p-4">
              <label className="block w-fit">
                <span className="text-sm font-medium">
                  {t.validTill} <span className="font-normal text-muted">({t.optional})</span>
                </span>
                <input type="date" min={today} value={endsOn} onChange={(e) => setEndsOn(e.target.value)} disabled={disabled} className="mt-1 block rounded-lg border border-stone-300 bg-white px-3 py-2 text-base" />
              </label>
              <div>
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input type="checkbox" checked={withCode} onChange={(e) => setWithCode(e.target.checked)} disabled={disabled} className="size-5 accent-stone-900" />
                  {t.counterCode}
                </label>
                {withCode && (
                  <div className="mt-2 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        value={codeTyped}
                        onChange={(e) => setCodeTyped(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20))}
                        disabled={disabled}
                        placeholder="e.g. SWEET10"
                        className="w-44 rounded-lg border border-stone-300 bg-white px-3 py-2 font-mono text-sm tracking-wider uppercase"
                        aria-label="Counter code"
                      />
                      <button type="button" onClick={() => setCodeTyped(`${offerCodeWord(text)}-${digits.current}`)} className="rounded-lg bg-stone-100 px-3 py-2 text-sm font-medium text-stone-700">
                        ✨ Suggest one
                      </button>
                    </div>
                    <p className={`text-xs ${code && !codeOk ? "text-red-600" : "text-muted"}`}>
                      {code && !codeOk ? "Use 3 to 20 letters or numbers (A–Z, 0–9, -)." : "Type your own code. When a customer shows it, tap “+1 came” in Sent."}
                    </p>
                  </div>
                )}
              </div>
              <label className="block">
                <span className="text-sm font-medium">
                  {t.link} <span className="font-normal text-muted">({t.optional})</span>
                </span>
                <input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value.slice(0, 300))} type="url" inputMode="url" disabled={disabled} placeholder="instagram.com/reel/…" className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base" />
              </label>
            </div>
          </details>


      {previewing && (
        // Dark cover for the tallest screen size (browser bars hidden), so the page never peeks through.
        <div className="fixed inset-x-0 top-0 z-50 h-[100lvh] bg-stone-950" aria-hidden="true" />
      )}
      {previewing && (
        <div className="fixed inset-0 z-50 flex flex-col items-center overflow-y-auto overscroll-contain bg-stone-950 px-4 pt-4 pb-0" role="dialog" aria-modal="true" aria-label="Offer preview">
          <p className="mt-2 shrink-0 text-sm font-semibold text-white">{t.previewTitle}</p>
          {/* The notification itself */}
          <div className="mt-3 w-full max-w-sm shrink-0 overflow-hidden rounded-2xl bg-white/95 shadow-lg">
            <div className="flex items-start gap-3 p-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-100 text-xs font-bold text-brand-700">{initials(shopName)}</span>
              <span className="min-w-0 text-sm">
                <span className="block font-semibold">{shopName}</span>
                <span className="block break-words text-stone-700">{text || "Your offer appears here"}</span>
              </span>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {imageUrl && <img src={imageUrl} alt="" className="max-h-40 w-full object-cover" />}
          </div>
          <p className="mt-2 shrink-0 text-xs text-white/80">↓ after tapping it (scroll to see it all)</p>
          {/* The page, inside a phone frame */}
          {/* shrink-0: keep the full height and let the overlay scroll (never squeeze and cut). */}
          <div className="mt-2 w-full max-w-sm shrink-0 overflow-hidden rounded-[2rem] border-[6px] border-stone-800 bg-stone-50 shadow-2xl">
            <div className="flex min-h-[28rem] flex-col px-5 pt-8 pb-6">
              <ShopHeader name={shopName} logoUrl={logoUrl} />
              <OfferCard
                shopName={shopName}
                mapsUrl={mapsUrl}
                phone={phone}
                text={text}
                endsAt={endsOn ? `${endsOn}T23:59:59+05:30` : null}
                imageUrl={imageUrl}
                code={activeCode || null}
                linkUrl={cleanSocialUrl(linkUrl).value || null}
                instagramUrl={instagramUrl}
                facebookUrl={facebookUrl}
              />
              {wheelEnabled && wheelOn && (
                <div className="mt-6">
                  <WheelPreview prizes={prizes} shopName={shopName} useDays={Number(useDays) || 7} codeMode={codeMode} ownCode={ownCode.trim().toUpperCase()} inPage />
                </div>
              )}
              <p className="mt-4 text-center text-sm text-stone-500 underline">Stop offers from {shopName}</p>
            </div>
          </div>
          {/* Always reachable while scrolling. */}
          <div className="sticky bottom-0 mt-4 flex w-full max-w-sm shrink-0 gap-2 bg-stone-950 pt-3 pb-4">
            <button type="button" onClick={() => setPreviewing(false)} className="flex-1 rounded-xl bg-white py-3 font-semibold text-ink">
              ✏️ {t.edit}
            </button>
            <button
              type="button"
              disabled={disabled || text.trim().length < 3 || left <= 0}
              onClick={() => {
                setPreviewing(false);
                setConfirming(true);
              }}
              className="flex-1 rounded-xl bg-brand-500 py-3 font-semibold text-white disabled:opacity-50"
            >
              🔔 {t.sendThis}
            </button>
          </div>
        </div>
      )}


          {confirming ? (
            <div className="space-y-3 rounded-2xl bg-amber-50 p-4 ring-1 ring-amber-200">
              <p className="text-lg font-semibold">{t.areYou}</p>
              <p className="text-sm text-stone-700">
                👥 {fmtNum(followers)} {t.people} · {used + 1}/{limit} {t.usedOf}
              </p>
              <div className="flex gap-3">
                <button type="button" onClick={send} disabled={busy} className={`flex-1 ${big} bg-emerald-600 text-white disabled:opacity-60`}>
                  {busy ? t.sending : `✓ ${t.yesSend}`}
                </button>
                <button type="button" onClick={() => setConfirming(false)} disabled={busy} className={backBtn}>
                  {t.cancel}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <button type="button" onClick={() => setConfirming(true)} disabled={disabled || text.trim().length < 3 || left <= 0} className={`w-full ${big} bg-emerald-600 text-white shadow-md disabled:opacity-40`}>
                🔔 {t.sendOffer}
              </button>
              <div className="flex gap-3">
                <button type="button" onClick={() => setStep(2)} className={backBtn}>
                  ‹ {t.back}
                </button>
                <button type="button" onClick={() => setPreviewing(true)} disabled={text.trim().length < 3} className="flex-1 rounded-2xl bg-stone-100 py-4 text-base font-semibold text-stone-800 disabled:opacity-40">
                  👁 {t.seeLook}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {posterOpen && (
        <BannerEditor text={text.trim()} endsOn={endsOn} code={activeCode} shopSlug={shopSlug} shopName={shopName} logoUrl={logoUrl} offerPhotoUrl={imageUrl} showBrand={showBrand} phone={phone} instagramUrl={instagramUrl} facebookUrl={facebookUrl} packs={packs} onClose={() => setPosterOpen(false)} />
      )}
    </section>
  );
}
