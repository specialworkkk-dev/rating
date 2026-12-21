"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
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

const IDEAS = ["🎉 Festival offer: 20% off", "Grand opening this Sunday!", "Buy 1 Get 1 free", "Open all 7 days"];

/**
 * The poster maker as a page of its own (not tied to sending an offer). A few optional words here,
 * then the same editor as in the offer composer. Nothing is sent to anyone; the poster stays on the owner's phone.
 */
export default function PosterMaker({ shopSlug, shopName, logoUrl, showBrand, phone, instagramUrl, facebookUrl, packs, followQr, title, openLabel }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [code, setCode] = useState("");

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
              Make a picture for Instagram, WhatsApp status or Facebook. Pick a style, add your words and photo, then download or share it. It stays on your phone and is not sent to anyone.
            </p>
          </div>
        </div>

        <label className="block">
          <span className="text-sm font-medium">What should it say? (optional)</span>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={200}
            rows={3}
            placeholder="e.g. Diwali sale: flat 20% off on all sweets"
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
            <span className="text-sm font-medium">Valid till (optional)</span>
            <input type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} className={`${inputClass} mt-1`} />
          </label>
          <label className="block">
            <span className="text-sm font-medium">Code for the counter (optional)</span>
            <input value={code} onChange={(e) => setCode(e.target.value.slice(0, 24))} placeholder="e.g. DIWALI20" className={`${inputClass} mt-1`} />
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
        <p className="text-xs text-muted">You can change every word, the colours and the photo inside the maker too.</p>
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
