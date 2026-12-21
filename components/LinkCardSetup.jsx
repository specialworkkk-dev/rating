"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { copyText } from "@/lib/bannerCaption";
import { defaultLine, LINK_CARD_LINE_MAX, LINK_CARD_STYLES } from "@/lib/linkCardCore";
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

      <div className="rounded-2xl p-6 text-center shadow-sm" style={{ background: `linear-gradient(135deg, ${s.from}, ${s.to})`, color: s.text }} aria-label="Card preview">
        <p className="text-xl font-bold">{shopName}</p>
        <p className="mt-1 text-sm opacity-90">{v.line || defaultLine(v.target)}</p>
        <span className="mt-3 inline-block rounded-full px-4 py-1.5 text-xs font-semibold" style={{ background: s.chip, color: s.chipText }}>
          Tap to open →
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={busy || !dirty} className={btnSecondary}>
          {busy ? "Saving…" : "Save"}
        </button>
        {saved.on && !dirty && (
          <>
            <button type="button" onClick={copy} className="inline-flex items-center rounded-lg bg-stone-900 px-3 py-2 text-sm font-semibold text-white">
              {copied ? "✓ Copied" : "Copy card link"}
            </button>
            <a href={`https://wa.me/?text=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
              Share on WhatsApp
            </a>
          </>
        )}
      </div>
      {saved.on && !dirty && <p className="break-all text-xs text-muted">{url}</p>}
      {msg && <p className={`text-sm ${msg.type === "error" ? "text-red-600" : "text-emerald-700"}`}>{msg.text}</p>}
      <p className="text-xs text-muted">Instagram doesn’t let a picture be tapped as a link. On Instagram, keep using your bio link; the card shows up wherever you paste this link in a message.</p>
    </form>
  );
}
