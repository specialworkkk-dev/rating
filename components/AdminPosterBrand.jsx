"use client";

import { useState } from "react";
import { BRAND_LANGS, BRAND_TEXT_MAX, brandLine, splitBrandLine } from "@/lib/posterBrandCore";
import { btnPrimary, btnSecondary, card, smallInputClass } from "./ui";

const LABEL = { en: "English (also printed on the rating poster)", hi: "Hindi", gu: "Gujarati" };

/** What the badge looks like: the logo, then the line in one or two rows. */
function Preview({ logo, text }) {
  const [a, b] = splitBrandLine(text);
  return (
    <div className="inline-flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-stone-300">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} alt="" className="size-12 rounded-full" />
      <div className="text-sm leading-tight font-bold text-stone-900">
        <div>{a}</div>
        {b && <div>{b}</div>}
      </div>
    </div>
  );
}

/** Admin: the logo and the line printed above the QR on posters of shops that have the badge switched on. */
export default function AdminPosterBrand({ initial }) {
  const [raw, setRaw] = useState(initial.raw);
  const [text, setText] = useState(initial.text);
  const [logo, setLogo] = useState(initial.logo);
  const [custom, setCustom] = useState(initial.custom);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function call(url, init, okText, after) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(url, init);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      after?.(json);
      setMsg({ ok: true, text: okText });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  const saveText = () =>
    call("/api/admin/poster-brand", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: raw }) }, "Saved. New posters use these lines.", (j) => {
      setText(j.text);
      setRaw(j.raw);
    });
  const upload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    call("/api/admin/poster-brand", { method: "POST", body: fd }, "Logo saved. New posters use it.", (j) => {
      setLogo(j.logo);
      setCustom(j.custom);
    });
  };
  const reset = () =>
    call("/api/admin/poster-brand", { method: "DELETE" }, "Back to the Nearby Deals icon.", (j) => {
      setLogo(j.logo);
      setCustom(j.custom);
    });

  return (
    <div className="space-y-5" data-testid="admin-poster-brand">
      <p className="text-sm text-stone-700">
        Shops you switch this on for (Admin → shop → QR tab) get this small badge directly above the QR on their rating poster and their Nearby Deals poster. It tells customers the code is from a known, trusted app. Nothing changes for shops that have it off.
      </p>

      <section className={`${card} space-y-3`}>
        <h2 className="font-semibold">Logo</h2>
        <div className="flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} alt="Current logo" className="size-20 rounded-2xl bg-stone-100 ring-1 ring-stone-200" data-testid="brand-logo" />
          <div className="space-y-2">
            <p className="text-xs text-muted">{custom ? "Your own logo." : "The Nearby Deals icon that comes with the app."} A square picture works best (JPG, PNG or WebP).</p>
            <div className="flex flex-wrap gap-2">
              <label className={`${btnSecondary} cursor-pointer`}>
                Upload a logo
                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={upload} disabled={busy} data-testid="brand-logo-file" />
              </label>
              {custom && (
                <button type="button" className={btnSecondary} onClick={reset} disabled={busy}>
                  Use the Nearby Deals icon
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className={`${card} space-y-3`}>
        <h2 className="font-semibold">The line above the QR</h2>
        <p className="text-xs text-muted">Leave a box empty to use the built-in line. Hindi and Gujarati posters use their own line, or the English one when theirs is empty. Up to {BRAND_TEXT_MAX} letters.</p>
        {BRAND_LANGS.map((k) => (
          <label key={k} className="block text-sm font-medium">
            {LABEL[k]}
            <input
              value={raw[k]}
              maxLength={BRAND_TEXT_MAX}
              onChange={(e) => setRaw((v) => ({ ...v, [k]: e.target.value }))}
              placeholder={brandLine({ en: raw.en }, k)}
              className={`${smallInputClass} mt-1`}
              data-testid={`brand-text-${k}`}
            />
          </label>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={btnPrimary} onClick={saveText} disabled={busy} data-testid="brand-save">
            Save the lines
          </button>
        </div>
        <div>
          <p className="mb-1 text-xs font-medium text-muted">Preview (English)</p>
          <Preview logo={logo} text={brandLine(raw, "en")} />
        </div>
      </section>
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>
          {msg.text}
        </p>
      )}
    </div>
  );
}
