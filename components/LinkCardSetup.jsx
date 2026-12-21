"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { copyText } from "@/lib/bannerCaption";
import { defaultLine, LINK_CARD_LINE_MAX, LINK_CARD_STYLES } from "@/lib/linkCardCore";
import { CARD_SHAPES, linkCardFile } from "@/lib/linkCardCanvas";
import { btnSecondary, card } from "./ui";

const input = "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm";

/** Optional: a share link that appears as a picture card in WhatsApp / Telegram / Facebook (owner dashboard). */
export default function LinkCardSetup({ baseUrl, slug, initial, can, shopName }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false); // the phone's own share sheet (WhatsApp, Telegram, Instagram…)
  useEffect(() => setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function"), []);
  // The light picture version of the card (a small JPEG), made in the browser so it can be shared as a real picture.
  const [shape, setShape] = useState("square");
  const [pic, setPic] = useState(null); // { file, href, kb }
  const [canShareFile, setCanShareFile] = useState(false);
  useEffect(() => {
    setPic(null); // never offer the picture of an earlier style/shape while the new one is being drawn
    if (!saved.on) return;
    let alive = true;
    let href = "";
    linkCardFile({ name: shopName, ...saved }, shape, `card-${slug}.jpg`).then((file) => {
      if (!alive || !file) return;
      href = URL.createObjectURL(file);
      setPic({ file, href, kb: Math.max(1, Math.round(file.size / 1024)) });
      setCanShareFile(typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }));
    });
    return () => {
      alive = false;
      if (href) setTimeout(() => URL.revokeObjectURL(href), 10_000);
    };
  }, [saved, shape, shopName, slug]);
  const url = `${baseUrl}/r/${slug}/card`;
  const s = LINK_CARD_STYLES[v.style] || LINK_CARD_STYLES.sunset;
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);

  const set = (patch) => {
    setMsg(null);
    setV((x) => ({ ...x, ...patch }));
  };

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/dashboard/link-card", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(v),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setMsg({ type: "error", text: json?.error || "Couldn’t save" });
    setV(json.linkCard);
    setSaved(json.linkCard);
    setMsg({ type: "ok", text: json.linkCard.on ? "✓ Saved. Your card link is ready to share." : "✓ Saved. The card is off." });
    router.refresh();
  }

  async function share() {
    try {
      await navigator.share({ title: shopName, text: saved.line || defaultLine(saved.target), url });
    } catch {
      // closed the sheet: nothing to do
    }
  }

  async function sharePicture() {
    if (!pic) return;
    try {
      await navigator.share({ files: [pic.file], title: shopName, text: `${saved.line || defaultLine(saved.target)} ${url}` });
    } catch {
      // closed the sheet: nothing to do
    }
  }

  async function copy() {
    const ok = await copyText(url);
    setCopied(ok);
    if (ok) setTimeout(() => setCopied(false), 2500);
  }

  return (
    <form onSubmit={save} className={`${card} space-y-3`}>
      <div>
        <h2 className="font-semibold">🪪 Link card (optional)</h2>
        <p className="mt-1 text-xs text-muted">
          Share one link that shows up as a picture card in WhatsApp, Telegram and Facebook. Tapping the card opens your page. Off unless you switch it on. Your rating page and feedback are not affected.
        </p>
      </div>
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={v.on} onChange={(e) => set({ on: e.target.checked })} className="size-4" />
        Use my link card
      </label>

      <fieldset className="space-y-1 text-sm">
        <legend className="text-xs font-medium text-muted">When someone taps the card, open my</legend>
        {[
          { key: "offers", label: "Offers page (follow for offers)", ok: can.offers, why: "Needs the Offers add-on." },
          { key: "shop", label: "Shop page (menu, timings, call, directions)", ok: can.shop, why: "Needs a published Shop page." },
        ].map((o) => (
          <label key={o.key} className={`flex items-center gap-2 ${o.ok ? "" : "opacity-50"}`}>
            <input type="radio" name="target" checked={v.target === o.key} disabled={!o.ok} onChange={() => set({ target: o.key })} />
            {o.label}
            {!o.ok && <span className="text-xs text-muted">· {o.why}</span>}
          </label>
        ))}
      </fieldset>

      <div>
        <p className="text-xs font-medium text-muted">Card style</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {Object.entries(LINK_CARD_STYLES).map(([key, st]) => (
            <button
              key={key}
              type="button"
              onClick={() => set({ style: key })}
              aria-pressed={v.style === key}
              aria-label={st.label}
              title={st.label}
              className={`h-9 w-14 rounded-lg ring-offset-2 ${v.style === key ? "ring-2 ring-stone-900" : "ring-1 ring-stone-300"}`}
              style={{ background: `linear-gradient(135deg, ${st.from}, ${st.to})` }}
            />
          ))}
        </div>
      </div>

      <label className="block">
        <span className="text-xs font-medium text-muted">Words under your shop name (optional)</span>
        <input value={v.line} onChange={(e) => set({ line: e.target.value })} maxLength={LINK_CARD_LINE_MAX} placeholder={defaultLine(v.target)} className={input} />
        <span className="mt-0.5 block text-xs text-muted">The card picture is drawn in English letters. Hindi or Gujarati words show in the link’s title but not on the picture.</span>
      </label>

      {saved.on && !dirty ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className="block rounded-2xl p-6 text-center shadow-sm active:scale-[0.99]" style={{ background: `linear-gradient(135deg, ${s.from}, ${s.to})`, color: s.text }} aria-label="Open your link card">
          <span className="block text-xl font-bold">{shopName}</span>
          <span className="mt-1 block text-sm opacity-90">{v.line || defaultLine(v.target)}</span>
          <span className="mt-3 inline-block rounded-full px-4 py-1.5 text-xs font-semibold" style={{ background: s.chip, color: s.chipText }}>
            Tap to open →
          </span>
        </a>
      ) : (
        <button
          type="button"
          onClick={() => setMsg({ type: "error", text: v.on ? "Press Save first, then tap the card to try it." : "Tick “Use my link card” and press Save first, then tap the card to try it." })}
          className="block w-full rounded-2xl p-6 text-center shadow-sm"
          style={{ background: `linear-gradient(135deg, ${s.from}, ${s.to})`, color: s.text }}
          aria-label="Card preview"
        >
          <span className="block text-xl font-bold">{shopName}</span>
          <span className="mt-1 block text-sm opacity-90">{v.line || defaultLine(v.target)}</span>
          <span className="mt-3 inline-block rounded-full px-4 py-1.5 text-xs font-semibold" style={{ background: s.chip, color: s.chipText }}>
            Tap to open →
          </span>
        </button>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={busy || !dirty} className={btnSecondary}>
          {busy ? "Saving…" : "Save"}
        </button>
      </div>

      {saved.on && (
        <div className="space-y-2 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
          <p className="text-sm font-medium">Share your card</p>
          <div className="flex flex-wrap gap-2">
            {canShare && (
              <button type="button" onClick={share} className="inline-flex items-center rounded-lg bg-stone-900 px-3 py-2 text-sm font-semibold text-white">
                Share link…
              </button>
            )}
            <a href={`https://wa.me/?text=${encodeURIComponent(`${saved.line || defaultLine(saved.target)} ${url}`)}`} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
              WhatsApp
            </a>
            <a href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(saved.line || defaultLine(saved.target))}`} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
              Telegram
            </a>
            <button type="button" onClick={copy} className={btnSecondary}>
              {copied ? "✓ Copied" : "Copy link"}
            </button>
          </div>

          <div className="border-t border-stone-200 pt-2">
            <p className="text-sm font-medium">Or share it as a picture</p>
            <p className="text-xs text-muted">A very light picture (about {pic ? `${pic.kb} KB` : "30 KB"}) for WhatsApp, Instagram and Facebook. A picture can’t be tapped, so send the link along with it.</p>
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Picture shape">
              {Object.entries(CARD_SHAPES).map(([key, sh]) => (
                <button key={key} type="button" onClick={() => setShape(key)} aria-pressed={shape === key} className={`rounded-lg border px-2.5 py-1.5 text-xs ${shape === key ? "border-ink bg-white font-medium" : "border-stone-300"}`}>
                  {sh.label} <span className="text-muted">· {sh.hint}</span>
                </button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {canShareFile && (
                <button type="button" onClick={sharePicture} disabled={!pic} className="inline-flex items-center rounded-lg bg-stone-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">
                  Share picture…
                </button>
              )}
              {pic ? (
                <a href={pic.href} download={`card-${slug}.jpg`} className={btnSecondary}>
                  Download picture ({pic.kb} KB)
                </a>
              ) : (
                <span className={`${btnSecondary} opacity-60`}>Preparing picture…</span>
              )}
            </div>
          </div>
          <p className="break-all text-xs text-muted">{url}</p>
          {dirty && <p className="text-xs text-amber-700">You changed something. Press Save so the shared card shows your latest changes.</p>}
        </div>
      )}
      {msg && <p className={`text-sm ${msg.type === "error" ? "text-red-600" : "text-emerald-700"}`}>{msg.text}</p>}
      <p className="text-xs text-muted">Instagram doesn’t let a picture be tapped as a link. On Instagram, keep using your bio link; the card shows up wherever you paste this link in a message.</p>
    </form>
  );
}
