"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { loadBannerFont, loadImage } from "@/lib/bannerAssets";
import { drawCard } from "@/lib/coinCardCanvas";
import { CARD_BACKGROUNDS, CARD_EMOJIS, CARD_LAYOUTS, CARD_SIZES, CARD_THEMES, CARD_TYPES, DEFAULT_CARD, LIMITS, cardTexts, cleanCardFields, findHypeWords, sizeOf, typeOf } from "@/lib/coinCards";
import { fmtFull } from "@/lib/format";
import { btnPrimary, btnSecondary, smallInputClass } from "./ui";

const EXAMPLES = {
  news: ["Spin & Win is live for shops", "Shops can now run a prize wheel linked to an offer. It is optional."],
  announcement: ["Community call this Saturday", "Join us in the group to ask anything about the burn."],
  event: ["Community call with the team", "Ask anything. Everyone is welcome."],
  burn: ["Daily burn report", "Every real rating burns supply. Verify on BscScan."],
  milestone: ["1 lakh scans reached!", "Thank you for every scan."],
  thanks: ["Thank you for being here", "Every member makes this community stronger."],
};

/** Admin → Coin: make a card (news, burn report, milestone…), download it, or post it to the Telegram channel. */
export default function CoinCardMaker({ botReady, botSetButBad, chat: savedChat, suggestedChat, footerDefault, log }) {
  const canvasRef = useRef(null);
  const assets = useRef({ coin: null });
  const [ready, setReady] = useState(false);
  const [f, setF] = useState({ ...DEFAULT_CARD, footer: footerDefault || "" });
  const [caption, setCaption] = useState("");
  const [silent, setSilent] = useState(false);
  const [chat, setChat] = useState(savedChat || suggestedChat || "");
  const [chatSaved, setChatSaved] = useState(savedChat || "");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(null);

  const clean = useMemo(() => cleanCardFields(f), [f]);
  const hype = useMemo(() => findHypeWords(`${cardTexts(clean)}\n${caption}`), [clean, caption]);
  const empty = !clean.title && !clean.message;
  const setStat = (i, key, value) => {
    const rows = [0, 1, 2].map((n) => ({ value: "", label: "", ...(f.stats?.[n] || {}) }));
    rows[i] = { ...rows[i], [key]: value };
    set({ stats: rows });
  };
  const set = (patch) => {
    setNote("");
    setError("");
    setSent(null);
    setF((x) => ({ ...x, ...patch }));
  };

  useEffect(() => {
    let live = true;
    (async () => {
      await loadBannerFont();
      assets.current.coin = await loadImage("/rbt-coin.png");
      if (live) setReady(true);
    })();
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const cv = canvasRef.current;
    if (cv && ready) drawCard(cv.getContext("2d"), clean, assets.current.coin);
  }, [clean, ready]);

  function changeType(id) {
    const [title, message] = EXAMPLES[id] || ["", ""];
    const wasDefault = f.emoji === typeOf(f.type).emoji || !f.emoji;
    set({ type: id, emoji: wasDefault ? typeOf(id).emoji : f.emoji, title: f.title || title, message: f.message || message });
  }

  const blob = () =>
    new Promise((resolve) => {
      const cv = canvasRef.current;
      drawCard(cv.getContext("2d"), clean, assets.current.coin);
      cv.toBlob((b) => resolve(b), "image/png");
    });

  async function download() {
    setError("");
    const b = await blob();
    if (!b) return setError("Couldn’t make the picture");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = `rbt-${clean.type}-${new Date().toISOString().slice(0, 10)}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setNote("Downloaded. You can post it to Telegram yourself, or use the Send button.");
  }

  async function saveChat() {
    setError("");
    setNote("");
    const res = await fetch("/api/admin/coin/card/target", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat }),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    if (!res?.ok) return setError(json?.error || "Couldn’t save the channel");
    setChatSaved(json.chat || "");
    setChat(json.chat || "");
    setNote(json.chat ? `Cards will be posted to ${json.chat}.` : "Channel cleared.");
  }

  async function send() {
    setError("");
    setNote("");
    setSent(null);
    if (!window.confirm(`Post this card to ${chatSaved} now? Everyone in the channel will see it.`)) return;
    setBusy("send");
    const b = await blob();
    if (!b) {
      setBusy("");
      return setError("Couldn’t make the picture");
    }
    const form = new FormData();
    form.set("image", b, "card.png");
    form.set("fields", JSON.stringify(clean));
    form.set("caption", caption);
    form.set("silent", silent ? "1" : "0");
    const res = await fetch("/api/admin/coin/card", { method: "POST", body: form }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy("");
    if (!res?.ok) return setError(json?.error || "Couldn’t send it");
    setSent(json);
    setNote("Posted to Telegram.");
  }

  const lbl = "text-xs font-medium";
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div>
            <p className={lbl}>Kind of card</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {CARD_TYPES.map((t) => (
                <button key={t.id} type="button" onClick={() => changeType(t.id)} aria-pressed={f.type === t.id} className={`rounded-full border px-3 py-1.5 text-sm ${f.type === t.id ? "border-ink bg-ink text-white" : "border-stone-300 bg-white"}`}>
                  {t.emoji} {t.label}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className={lbl}>Title (big)</span>
            <input className={`${smallInputClass} mt-1`} value={f.title} maxLength={LIMITS.title} onChange={(e) => set({ title: e.target.value })} placeholder="Daily burn report" />
            <span className="text-xs text-muted">{f.title.length}/{LIMITS.title}</span>
          </label>
          <label className="block">
            <span className={lbl}>Message (small)</span>
            <textarea className={`${smallInputClass} mt-1 min-h-20`} value={f.message} maxLength={LIMITS.message} onChange={(e) => set({ message: e.target.value })} placeholder="What do you want to say?" />
            <span className="text-xs text-muted">{f.message.length}/{LIMITS.message}</span>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={lbl}>Big number (optional)</span>
              <input className={`${smallInputClass} mt-1`} value={f.bigNumber} maxLength={LIMITS.bigNumber} onChange={(e) => set({ bigNumber: e.target.value })} placeholder="50,000" />
            </label>
            <label className="block">
              <span className={lbl}>Under the number (optional)</span>
              <input className={`${smallInputClass} mt-1`} value={f.bigLabel} maxLength={LIMITS.bigLabel} onChange={(e) => set({ bigLabel: e.target.value })} placeholder="RBT burned today" />
            </label>
            <label className="block">
              <span className={lbl}>Date line (optional)</span>
              <input className={`${smallInputClass} mt-1`} value={f.dateLine} maxLength={LIMITS.dateLine} onChange={(e) => set({ dateLine: e.target.value })} placeholder="Sat 4 Jan · 6 PM IST" />
            </label>
            <label className="block">
              <span className={lbl}>Bottom line (optional)</span>
              <input className={`${smallInputClass} mt-1`} value={f.footer} maxLength={LIMITS.footer} onChange={(e) => set({ footer: e.target.value })} placeholder="your-coin-site.com" />
            </label>
          </div>

          <div>
            <p className={lbl}>Layout</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {CARD_LAYOUTS.map((l) => (
                <button key={l.id} type="button" title={l.hint} onClick={() => set({ layout: l.id })} aria-pressed={f.layout === l.id} className={`rounded-full border px-3 py-1.5 text-sm ${f.layout === l.id ? "border-ink bg-ink text-white" : "border-stone-300 bg-white"}`}>
                  {l.label}
                </button>
              ))}
            </div>
            <p className="mt-1 text-xs text-muted">{CARD_LAYOUTS.find((l) => l.id === f.layout)?.hint}</p>
          </div>

          {f.layout === "stats" && (
            <div>
              <p className={lbl}>Numbers in the row (up to 3)</p>
              <div className="mt-1 grid gap-2 sm:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="space-y-1">
                    <input className={smallInputClass} aria-label={`Number ${i + 1}`} value={f.stats?.[i]?.value || ""} maxLength={LIMITS.statValue} onChange={(e) => setStat(i, "value", e.target.value)} placeholder={["1,200", "50,000", "300"][i]} />
                    <input className={smallInputClass} aria-label={`Caption ${i + 1}`} value={f.stats?.[i]?.label || ""} maxLength={LIMITS.statLabel} onChange={(e) => setStat(i, "label", e.target.value)} placeholder={["scans today", "RBT burned", "shops"][i]} />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className={lbl}>Background</p>
            <div className="mt-1 flex flex-wrap gap-2">
              {CARD_BACKGROUNDS.map((b) => (
                <button key={b.id} type="button" onClick={() => set({ bg: b.id })} aria-pressed={f.bg === b.id} className={`rounded-full border px-3 py-1.5 text-sm ${f.bg === b.id ? "border-ink bg-ink text-white" : "border-stone-300 bg-white"}`}>
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className={lbl}>Picture next to the title</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {CARD_EMOJIS.map((e) => (
                <button key={e || "none"} type="button" onClick={() => set({ emoji: e })} aria-pressed={f.emoji === e} aria-label={e ? `Use ${e}` : "No picture"} className={`size-10 rounded-lg border text-xl ${f.emoji === e ? "border-ink bg-stone-100" : "border-stone-300 bg-white"}`}>
                  {e || "∅"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className={lbl}>Colours</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {CARD_THEMES.map((t) => (
                  <button key={t.id} type="button" onClick={() => set({ theme: t.id })} aria-pressed={f.theme === t.id} className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${f.theme === t.id ? "border-ink" : "border-stone-300"}`}>
                    <span className="size-4 rounded-full ring-1 ring-black/20" style={{ background: `linear-gradient(135deg, ${t.bg2}, ${t.accent})` }} />
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className={lbl}>Shape</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {CARD_SIZES.map((s) => (
                  <button key={s.id} type="button" onClick={() => set({ size: s.id })} aria-pressed={f.size === s.id} className={`rounded-full border px-3 py-1.5 text-sm ${f.size === s.id ? "border-ink bg-ink text-white" : "border-stone-300 bg-white"}`}>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={f.logo} onChange={(e) => set({ logo: e.target.checked })} /> Show the coin and “RBT”
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={f.disclaimer} onChange={(e) => set({ disclaimer: e.target.checked })} /> Show “Not financial advice. Crypto is risky.”
            </label>
          </div>
        </div>

        <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
          <canvas ref={canvasRef} className="w-full rounded-xl bg-stone-200 shadow ring-1 ring-black/10" style={{ aspectRatio: `${sizeOf(clean.size).w} / ${sizeOf(clean.size).h}`, width: clean.size === "story" ? "min(100%, 42vh)" : undefined, marginInline: "auto", display: "block" }} aria-label="Preview of the card" />
          {!ready && <p className="text-xs text-muted">Loading fonts…</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnSecondary} onClick={download} disabled={empty || !ready}>
              ⬇ Download picture
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-3 rounded-xl bg-stone-50 p-4">
        <h3 className="font-semibold">Post to Telegram</h3>
        {!botReady && (
          <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950 ring-1 ring-amber-200">
            <p className="font-semibold">{botSetButBad ? "The bot token in Vercel doesn’t look right." : "The Telegram bot isn’t set up yet."} Download still works. To post from here:</p>
            <ol className="mt-1 list-decimal space-y-0.5 pl-5">
              <li>In Telegram, open <b>@BotFather</b>, send <code>/newbot</code>, and follow the steps. It gives you a token.</li>
              <li>In your channel → Administrators → <b>Add Administrator</b> → pick the bot → keep only <b>Post messages</b>.</li>
              <li>In Vercel → your project → Settings → Environment Variables, add <code>TELEGRAM_BOT_TOKEN</code> with that token, then redeploy. <b>Never paste the token in chat or in the code.</b></li>
            </ol>
          </div>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <label className="block min-w-56 flex-1">
            <span className={lbl}>Channel to post to</span>
            <input className={`${smallInputClass} mt-1`} value={chat} onChange={(e) => setChat(e.target.value)} placeholder="@ReviewBoosterRBT" autoCapitalize="none" spellCheck={false} />
          </label>
          <button type="button" className={btnSecondary} onClick={saveChat} disabled={chat.trim() === chatSaved}>
            Save channel
          </button>
        </div>
        <label className="block">
          <span className={lbl}>Words posted with the card (optional)</span>
          <textarea className={`${smallInputClass} mt-1 min-h-20`} value={caption} maxLength={LIMITS.caption} onChange={(e) => setCaption(e.target.value)} placeholder="Plain text. A link like https://your-site.com becomes clickable." />
          <span className="text-xs text-muted">{caption.length}/{LIMITS.caption}</span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={silent} onChange={(e) => setSilent(e.target.checked)} /> Post quietly (no notification sound)
        </label>
        {hype.length > 0 && (
          <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800 ring-1 ring-red-200">
            Please remove words that sound like a promise of price or profit: {hype.map((w) => `“${w}”`).join(", ")}. Cards are for plain news.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className={btnPrimary} onClick={send} disabled={!botReady || !chatSaved || empty || hype.length > 0 || Boolean(busy) || !ready}>
            {busy === "send" ? "Sending…" : "Send to Telegram"}
          </button>
          {botReady && !chatSaved && <span className="text-sm text-muted">Save the channel first.</span>}
        </div>
        {error && <p className="text-sm text-red-700">{error}</p>}
        {note && !error && (
          <p className="text-sm text-emerald-700">
            {note}{" "}
            {sent?.url && (
              <a href={sent.url} target="_blank" rel="noreferrer" className="underline">
                Open the post ↗
              </a>
            )}
          </p>
        )}
        {log?.length > 0 && (
          <div>
            <p className={lbl}>Recently posted</p>
            <ul className="mt-1 divide-y divide-stone-200 text-sm">
              {log.map((c, i) => (
                <li key={`${c.at}-${i}`} className="flex flex-wrap items-center gap-2 py-1.5">
                  <span className="text-muted">{fmtFull(c.at)}</span>
                  <span className="min-w-0 flex-1 truncate">{c.title}</span>
                  <span className="text-xs text-muted">{c.by}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <p className="text-xs text-muted">Plain words only. Don’t promise any price, profit or return. Cards use the same look as the coin page. Nothing about shops or customers can appear on a card.</p>
    </div>
  );
}
