"use client";

import { useEffect, useRef, useState } from "react";
import { POSTER_FORMATS, POSTER_THEMES } from "@/lib/offerPosterConfig";
import { offerPosterBlob } from "@/lib/offerPosterCanvas";
import { btnPrimary, btnSecondary } from "./ui";

/** Make a picture of the offer to share on WhatsApp Status, Instagram or Facebook. */
export default function OfferPosterDialog({ text, endsOn, code, shopSlug, shopName, logoUrl, onClose }) {
  const [theme, setTheme] = useState("warm");
  const [format, setFormat] = useState("story");
  const [withQr, setWithQr] = useState(true);
  const [blobUrl, setBlobUrl] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const blobRef = useRef(null);

  // Draw (or redraw) the poster in this browser whenever a choice changes.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    setNote("");
    offerPosterBlob({
      shopName,
      logoUrl,
      text,
      endsOn,
      code,
      theme,
      format,
      qrUrl: withQr && shopSlug ? `${window.location.origin}/r/${shopSlug}/offers` : null,
    })
      .then((blob) => {
        if (cancelled) return;
        blobRef.current = blob;
        setBlobUrl(URL.createObjectURL(blob)); // the previous one is released by the effect below
      })
      .catch((e) => !cancelled && setError(e?.message || "Couldn’t make the poster"))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [theme, format, withQr, text, endsOn, code, shopName, logoUrl, shopSlug]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  useEffect(() => () => blobUrl && URL.revokeObjectURL(blobUrl), [blobUrl]);

  const fileName = `offer-${shopSlug || "poster"}-${format}.png`;

  function download() {
    if (!blobUrl) return;
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function share() {
    const blob = blobRef.current;
    if (!blob) return;
    const file = new File([blob], fileName, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (e) {
        if (e?.name === "AbortError") return; // closed the share sheet
      }
    }
    download();
    setNote("Saved to your phone. Open WhatsApp, Instagram or Facebook and pick it from your gallery.");
  }

  const chip = (on) => `rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap ${on ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`;

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain bg-stone-950/95 px-4 pt-4 pb-0" role="dialog" aria-modal="true" aria-label="Offer poster">
      <div className="mx-auto flex w-full max-w-sm shrink-0 flex-col">
        <p className="text-center text-sm font-semibold text-white">Your offer poster</p>

        <div className="mt-3 flex min-h-[18rem] items-center justify-center overflow-hidden rounded-2xl bg-stone-800">
          {blobUrl && !error ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={blobUrl} alt="Offer poster preview" className={`max-h-[55dvh] w-auto max-w-full object-contain ${loading ? "opacity-40" : ""}`} />
          ) : null}
          {loading && !blobUrl && <p className="text-sm text-white/70">Making your poster…</p>}
          {error && <p className="px-4 text-center text-sm text-red-300" role="alert">{error}</p>}
        </div>

        <div className="mt-3 space-y-2 rounded-2xl bg-white p-3">
          <div className="flex items-center gap-2 overflow-x-auto">
            <span className="shrink-0 text-xs text-muted">Size</span>
            {Object.entries(POSTER_FORMATS).map(([k, f]) => (
              <button key={k} type="button" onClick={() => setFormat(k)} className={chip(format === k)} aria-pressed={format === k}>
                {f.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-xs text-muted">Colour</span>
            {Object.entries(POSTER_THEMES).map(([k, t]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTheme(k)}
                aria-label={t.label}
                aria-pressed={theme === k}
                title={t.label}
                className={`size-8 rounded-full ring-2 ring-offset-2 ${theme === k ? "ring-stone-900" : "ring-transparent"}`}
                style={{ background: t.swatch }}
              />
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={withQr} onChange={(e) => setWithQr(e.target.checked)} className="size-4 accent-stone-900" />
            Add a QR code (customers scan it to follow your offers)
          </label>
        </div>

        {note && <p className="mt-2 text-center text-xs text-white/80">{note}</p>}
      </div>

      <div className="sticky bottom-0 mx-auto mt-auto flex w-full max-w-sm shrink-0 gap-2 bg-stone-950 pt-3 pb-4">
        <button type="button" onClick={onClose} className="rounded-xl bg-white px-4 py-3 font-semibold text-ink">
          Close
        </button>
        <button type="button" onClick={download} disabled={!blobUrl || loading || !!error} className={`${btnSecondary} flex-1 py-3`}>
          ⬇ Download
        </button>
        <button type="button" onClick={share} disabled={!blobUrl || loading || !!error} className={`${btnPrimary} flex-1 py-3`}>
          📤 Share
        </button>
      </div>
    </div>
  );
}
