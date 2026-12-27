"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { btnPrimary, btnSecondary, card } from "@/components/ui";
import { drawPromo, promoFile } from "@/lib/nearbyPromoCanvas";
import { loadBrandImage } from "@/lib/posterBrandCanvas";
import { PROMO_LANGS, promoWords } from "@/lib/nearbyPromoCore";

const SIZES = [
  ["a5", "dlPosterA5"],
  ["poster", "dlPosterA4"],
  ["square", "dlPosterSquare"],
  ["story", "dlPosterTall"],
];
const chipOn = "rounded-xl bg-ink px-3 py-2 text-sm font-semibold text-white";
const chipOff = "rounded-xl bg-stone-100 px-3 py-2 text-sm font-semibold text-stone-700 active:bg-stone-200";

/**
 * The shop's own "Special offer" poster: a loud red and gold picture with a QR that opens the shop in the Nearby Deals app.
 * Made in the owner's phone (so Hindi and Gujarati come out right). Print it for the cart, or send the picture on WhatsApp.
 */
export default function ShopPoster({ slug, name, area, url, lang: initialLang, w, brand = null }) {
  const [lang, setLang] = useState(PROMO_LANGS.some((l) => l.key === initialLang) ? initialLang : "en");
  const [shape, setShape] = useState("a5");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [canShare, setCanShare] = useState(false);
  const canvasRef = useRef(null);
  useEffect(() => setCanShare(typeof navigator !== "undefined" && typeof navigator.canShare === "function" && typeof navigator.share === "function"), []);

  // The "Nearby Deals" badge above the QR (only when the admin switched it on for this shop). The poster waits for the logo, so a download never misses it.
  const [brandImg, setBrandImg] = useState(undefined); // undefined = still loading, null = couldn't be read (words only)
  useEffect(() => {
    if (!brand) return;
    let live = true;
    loadBrandImage(brand.logo).then((img) => live && setBrandImg(img));
    return () => {
      live = false;
    };
  }, [brand]);
  const brandReady = !brand || brandImg !== undefined;
  const badge = brand && brandReady ? { text: brand.text[lang] || brand.text.en, img: brandImg } : null;

  const words = useMemo(() => promoWords(lang, { name, area }), [lang, name, area]);
  const opts = useMemo(() => ({ shape, theme: "offer", url, headline: words.headline, sub: "", chips: words.chips, scan: words.scan, foot: words.foot, offer: words.offer, brand: badge }), [shape, url, words, badge?.text, badge?.img]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (canvasRef.current) drawPromo(canvasRef.current, opts);
  }, [opts]);

  const fileName = `${slug}-poster-${shape}.jpg`;

  async function download() {
    setBusy(true);
    setMsg(null);
    const file = await promoFile(opts, fileName);
    setBusy(false);
    if (!file) return setMsg({ ok: false, text: w.dlPosterFail });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    setMsg({ ok: true, text: w.dlPosterSaved });
  }

  async function share() {
    setBusy(true);
    setMsg(null);
    const file = await promoFile(opts, fileName);
    setBusy(false);
    if (!file) return setMsg({ ok: false, text: w.dlPosterFail });
    try {
      if (!navigator.canShare({ files: [file] })) throw new Error("no files");
      await navigator.share({ files: [file], text: `${words.message} ${url}` });
    } catch (e) {
      if (e?.name !== "AbortError") setMsg({ ok: false, text: w.dlPosterNoShare });
    }
  }

  return (
    <section className={`${card} space-y-4`} data-testid="shop-poster">
      <div>
        <h2 className="text-lg font-bold">{w.dlPosterTitle}</h2>
        <p className="mt-1 text-sm text-stone-700">{w.dlPosterHint}</p>
      </div>
      <div className="mx-auto max-w-xs overflow-hidden rounded-2xl shadow-lg ring-1 ring-stone-200">
        <canvas ref={canvasRef} className="block h-auto w-full" aria-label={w.dlPosterTitle} role="img" data-testid="poster-canvas" />
      </div>
      <div>
        <p className="text-sm font-semibold">{w.dlPosterSize}</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {SIZES.map(([k, label]) => (
            <button key={k} type="button" onClick={() => setShape(k)} aria-pressed={shape === k} className={shape === k ? chipOn : chipOff}>{w[label]}</button>
          ))}
        </div>
      </div>
      <div>
        <p className="text-sm font-semibold">{w.dlPosterLang}</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {PROMO_LANGS.map((l) => (
            <button key={l.key} type="button" onClick={() => setLang(l.key)} aria-pressed={lang === l.key} className={lang === l.key ? chipOn : chipOff}>{l.label}</button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !brandReady} onClick={download} className={btnPrimary} data-testid="poster-download">{busy ? w.dlPosterBusy : w.dlPosterDownload}</button>
        {canShare && <button type="button" disabled={busy || !brandReady} onClick={share} className={btnSecondary}>{w.dlPosterShare}</button>}
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
      <p className="text-xs text-muted">{w.dlPosterNote}</p>
    </section>
  );
}
