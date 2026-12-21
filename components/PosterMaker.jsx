"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useBackLayers } from "./useBackLayers";
import { btnPrimary, card, inputClass } from "./ui";

// The banner editor is big, so it is only fetched when the owner opens it (and warmed up as they reach for the button).
const loadBannerEditor = () => import("./BannerEditor");
const BannerEditor = dynamic(loadBannerEditor, {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950 text-sm text-white" role="status">
      Opening the poster maker…
    </div>
  ),
});

// Today in India (the date box does not offer earlier days).
const IDEAS = ["🎉 Festival offer: 20% off", "Grand opening this Sunday!", "Buy 1 Get 1 free", "Open all 7 days"];

/**
 * The poster maker as a page of its own (not tied to sending an offer). A few optional words here,
 * then the same editor as in the offer composer. Nothing is sent to anyone; the poster stays on the owner's phone.
 */
export default function PosterMaker({ shopSlug, shopName, logoUrl, showBrand, phone, instagramUrl, facebookUrl, packs, followQr, title, openLabel, words }) {
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // read at each visit, not once when the server started
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [code, setCode] = useState("");
  // The phone's Back button closes the editor (it covers the whole screen) instead of leaving the page and losing the work.
  useBackLayers(open ? 1 : 0, () => setOpen(false));

  return (
    <>
      <section className={`${card} space-y-4`}>
        <div className="flex items-start gap-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-violet-50 text-2xl ring-1 ring-violet-200" aria-hidden="true">
            🖼
          </span>
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="text-sm text-muted">
              {words.intro}
            </p>
          </div>
        </div>

        <label className="block">
          <span className="text-sm font-medium">{words.what}</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={200}
            rows={3}
            placeholder={words.whatEx}
            className={`${inputClass} mt-1 resize-none`}
          />
          <span className="mt-1 flex flex-wrap gap-1.5">
            {IDEAS.map((i) => (
              <button key={i} type="button" onClick={() => setText(i)} className="rounded-full bg-stone-100 px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-200">
                {i}
              </button>
            ))}
          </span>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-medium">{words.till}</span>
            <input type="date" min={today} value={endsOn} onChange={(e) => setEndsOn(e.target.value)} className={`${inputClass} mt-1`} />
          </label>
          <label className="block">
            <span className="text-sm font-medium">{words.code}</span>
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20))} placeholder="DIWALI20" className={`${inputClass} mt-1`} />
          </label>
        </div>

        <button
          type="button"
          onClick={() => setOpen(true)}
          onPointerEnter={loadBannerEditor}
          onTouchStart={loadBannerEditor}
          onFocus={loadBannerEditor}
          className={`${btnPrimary} w-full py-4 text-lg`}
        >
          🖼 {openLabel}
        </button>
        <p className="text-xs text-muted">{words.note}</p>
      </section>

      {open && (
        <BannerEditor
          text={text.trim()}
          endsOn={endsOn || null}
          code={code.trim() || null}
          shopSlug={shopSlug}
          shopName={shopName}
          logoUrl={logoUrl}
          offerPhotoUrl={null}
          showBrand={showBrand}
          phone={phone}
          instagramUrl={instagramUrl}
          facebookUrl={facebookUrl}
          packs={packs}
          followQr={followQr}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
