"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { copyText } from "@/lib/bannerCaption";
import { drawPromo, promoFile } from "@/lib/nearbyPromoCanvas";
import { nearbyUrl, PROMO_LANGS, PROMO_SHAPES, PROMO_THEMES, promoWords } from "@/lib/nearbyPromoCore";
import { btnPrimary, btnSecondary, card, smallInputClass } from "@/components/ui";

const chipOn = "rounded-lg bg-ink px-3 py-1.5 text-sm font-medium text-white";
const chipOff = "rounded-lg bg-stone-100 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-200";

/** Advertisement picture for the Nearby Deals app (or one shop in it): preview, download, share, WhatsApp message. */
export default function NearbyPromo({ origin, shops }) {
  const [slug, setSlug] = useState(""); // "" = the whole app
  const [lang, setLang] = useState("en");
  const [theme, setTheme] = useState("sky");
  const [shape, setShape] = useState("square");
  const shop = shops.find((s) => s.slug === slug) || null;
  const url = nearbyUrl(origin, shop?.slug);
  const defaults = useMemo(() => promoWords(lang, shop), [lang, shop]);
  const [headline, setHeadline] = useState(defaults.headline);
  const [sub, setSub] = useState(defaults.sub);
  const [message, setMessage] = useState(defaults.message);
  // A new language or shop brings its own wording; the admin can still change the words after that.
  useEffect(() => {
    setHeadline(defaults.headline);
    setSub(defaults.sub);
    setMessage(defaults.message);
  }, [defaults]);

  const canvasRef = useRef(null);
  const opts = useMemo(
    () => ({ shape, theme, headline: headline.trim() || defaults.headline, sub: sub.trim(), chips: defaults.chips, scan: defaults.scan, foot: defaults.foot, url }),
    [shape, theme, headline, sub, defaults, url]
  );
  useEffect(() => {
    if (canvasRef.current) drawPromo(canvasRef.current, opts);
  }, [opts]);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [canShareFile, setCanShareFile] = useState(false);
  useEffect(() => setCanShareFile(typeof navigator !== "undefined" && typeof navigator.canShare === "function" && typeof navigator.share === "function"), []);
  const fileName = `nearby-deals${shop ? `-${shop.slug}` : ""}-${shape}.jpg`;
  const fullMessage = `${message.trim()} ${url}`;

  async function download() {
    setBusy(true);
    const file = await promoFile(opts, fileName);
    setBusy(false);
    if (!file) return setMsg({ ok: false, text: "Couldn’t make the picture. Please try again." });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    setMsg({ ok: true, text: `Saved ${fileName} (${Math.max(1, Math.round(file.size / 1024))} KB).` });
  }

  async function share() {
    setBusy(true);
    const file = await promoFile(opts, fileName);
    setBusy(false);
    if (!file) return setMsg({ ok: false, text: "Couldn’t make the picture. Please try again." });
    try {
      if (!navigator.canShare({ files: [file] })) throw new Error("no files");
      await navigator.share({ files: [file], text: fullMessage });
    } catch (e) {
      if (e?.name !== "AbortError") setMsg({ ok: false, text: "This phone can’t share the picture directly. Use “Download picture”, then attach it in WhatsApp." });
    }
  }

  async function copy(text, what) {
    const ok = await copyText(text);
    setMsg(ok ? { ok: true, text: `${what} copied.` } : { ok: false, text: "Couldn’t copy. Please select the text and copy it." });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <div className="order-2 space-y-4 lg:order-1">
        <section className={`${card} space-y-4`}>
          <label className="block text-sm font-medium">
            This advertisement is for
            <select value={slug} onChange={(e) => setSlug(e.target.value)} className={`${smallInputClass} mt-1`}>
              <option value="">The whole Nearby Deals app (all shops)</option>
              {shops.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.name}{s.area ? ` · ${s.area}` : ""}
                </option>
              ))}
            </select>
          </label>
          <div>
            <p className="text-sm font-medium">Language</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {PROMO_LANGS.map((l) => (
                <button key={l.key} type="button" onClick={() => setLang(l.key)} aria-pressed={lang === l.key} className={lang === l.key ? chipOn : chipOff}>{l.label}</button>
              ))}
            </div>
          </div>
          <div>
            <p className="text-sm font-medium">Size</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {Object.entries(PROMO_SHAPES).map(([k, s]) => (
                <button key={k} type="button" onClick={() => setShape(k)} aria-pressed={shape === k} title={s.hint} className={shape === k ? chipOn : chipOff}>{s.label}</button>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted">{PROMO_SHAPES[shape].hint}</p>
          </div>
          <div>
            <p className="text-sm font-medium">Colour</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {Object.entries(PROMO_THEMES).map(([k, t]) => (
                <button key={k} type="button" onClick={() => setTheme(k)} aria-pressed={theme === k} aria-label={t.label} className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium ring-2 ${theme === k ? "ring-ink" : "ring-transparent"} bg-stone-100`}>
                  <span className="size-5 rounded-full" style={{ background: `linear-gradient(135deg, ${t.stops[0]}, ${t.stops[2]})` }} />
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <label className="block text-sm font-medium">
            Big words
            <input value={headline} onChange={(e) => setHeadline(e.target.value)} maxLength={70} className={`${smallInputClass} mt-1`} />
          </label>
          <label className="block text-sm font-medium">
            Small line under it
            <input value={sub} onChange={(e) => setSub(e.target.value)} maxLength={110} className={`${smallInputClass} mt-1`} />
          </label>
        </section>

        <section className={`${card} space-y-3`}>
          <h2 className="font-semibold">Message to send with the picture</h2>
          <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} maxLength={300} className={`${smallInputClass}`} aria-label="Message" />
          <p className="break-all rounded-lg bg-stone-50 px-3 py-2 text-sm">{fullMessage}</p>
          <div className="flex flex-wrap gap-2">
            <a href={`https://wa.me/?text=${encodeURIComponent(fullMessage)}`} target="_blank" rel="noopener noreferrer" className={btnSecondary}>💬 Open WhatsApp with this message</a>
            <button type="button" onClick={() => copy(fullMessage, "Message")} className={btnSecondary}>Copy message</button>
            <button type="button" onClick={() => copy(url, "Link")} className={btnSecondary}>Copy link</button>
          </div>
          <p className="text-xs text-muted">WhatsApp can only fill in the message. To send the picture, share it with the button next to the picture, or download it and attach it.</p>
        </section>
      </div>

      <div className="order-1 space-y-3 lg:order-2">
        <div className={`${card} space-y-3 !p-3 lg:sticky lg:top-24`}>
          <canvas ref={canvasRef} className="mx-auto block max-h-[70vh] w-auto max-w-full rounded-xl ring-1 ring-stone-200" aria-label="Preview of the advertisement" />
          <div className="flex flex-wrap gap-2">
            {canShareFile && (
              <button type="button" onClick={share} disabled={busy} className={btnPrimary}>📤 Share picture</button>
            )}
            <button type="button" onClick={download} disabled={busy} className={canShareFile ? btnSecondary : btnPrimary}>⬇ Download picture</button>
          </div>
          {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
          <p className="text-xs text-muted">The QR code opens <b className="break-all">{url}</b>. Test it with your phone camera before printing.</p>
        </div>
      </div>
    </div>
  );
}
