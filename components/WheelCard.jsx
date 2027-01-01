"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Spin & Win on the poster-scan page. The owner adds it to chosen offers. It
// unlocks once the customer has followed (or joined on WhatsApp); one spin each.
// Free to play, no purchase needed. Never about ratings or reviews.

const PALETTES = { 2: ["#231c14", "#b45309"], 3: ["#231c14", "#b45309", "#7c2d12"] };
const GOLD = "#f5c451";
const C = 100;

const polar = (r, deg) => [C + r * Math.sin((deg * Math.PI) / 180), C - r * Math.cos((deg * Math.PI) / 180)];

function Segment({ i, n, label, fill }) {
  const seg = 360 / n;
  const [x1, y1] = polar(94, i * seg);
  const [x2, y2] = polar(94, (i + 1) * seg);
  const mid = (i + 0.5) * seg;
  const words = label.split(" ");
  let lines = [label];
  if (label.length > 11 && words.length > 1) {
    let best = 1;
    let diff = Infinity;
    for (let k = 1; k < words.length; k++) {
      const d = Math.abs(words.slice(0, k).join(" ").length - words.slice(k).join(" ").length);
      if (d < diff) {
        diff = d;
        best = k;
      }
    }
    lines = [words.slice(0, best).join(" "), words.slice(best).join(" ")];
  }
  const longest = Math.max(...lines.map((l) => l.length));
  const size = longest > 14 ? 6.2 : longest > 9 ? 7.4 : 9;
  return (
    <g>
      <path d={`M${C} ${C} L${x1} ${y1} A94 94 0 0 1 ${x2} ${y2} Z`} fill={fill} stroke={GOLD} strokeWidth="0.8" />
      <g transform={`rotate(${mid - 90} ${C} ${C})`}>
        <text x="180" y="100" textAnchor="end" fill="#fff8e1" fontSize={size} fontWeight="700" fontFamily="system-ui, sans-serif" dominantBaseline="middle">
          {lines.length === 1 ? (
            lines[0]
          ) : (
            lines.map((l, k) => (
              <tspan key={k} x="180" y={100 + (k === 0 ? -size * 0.6 : size * 0.6)}>
                {l}
              </tspan>
            ))
          )}
        </text>
      </g>
    </g>
  );
}

export function Wheel({ prizes, rotation, spinning, dim, reduced }) {
  const n = prizes.length;
  const pal = PALETTES[n % 2 === 0 ? 2 : 3];
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[300px]" style={{ filter: dim ? "grayscale(0.6) brightness(0.7)" : undefined }}>
      {/* pointer */}
      <svg viewBox="0 0 40 40" className="absolute top-[-6px] left-1/2 z-10 w-9 -translate-x-1/2 drop-shadow-md" aria-hidden="true">
        <path d="M20 38 L7 8 Q20 -2 33 8 Z" fill={GOLD} stroke="#7c2d12" strokeWidth="2" />
        <circle cx="20" cy="13" r="3.2" fill="#7c2d12" />
      </svg>
      <div
        className="size-full rounded-full"
        style={{ transform: `rotate(${rotation}deg)`, transition: spinning ? `transform ${reduced ? 0.4 : 4.6}s cubic-bezier(0.12, 0.7, 0.1, 1)` : "none", willChange: "transform" }}
      >
        <svg viewBox="0 0 200 200" className="size-full drop-shadow-xl" role="img" aria-label={`Prize wheel: ${prizes.map((p) => p.label).join(", ")}`}>
          <defs>
            <radialGradient id="rbHub" cx="35%" cy="30%" r="80%">
              <stop offset="0%" stopColor="#fff3c4" />
              <stop offset="100%" stopColor="#c58a14" />
            </radialGradient>
          </defs>
          <circle cx={C} cy={C} r="99" fill="#3b2a12" stroke={GOLD} strokeWidth="2.5" />
          {prizes.map((p, i) => (
            <Segment key={p.id} i={i} n={n} label={p.label} fill={pal[i % pal.length]} />
          ))}
          {Array.from({ length: n * 3 }, (_, i) => {
            const [x, y] = polar(96.5, (i * 360) / (n * 3));
            return <circle key={i} cx={x} cy={y} r="1.5" fill={GOLD} />;
          })}
          <circle cx={C} cy={C} r="15" fill="url(#rbHub)" stroke="#7c2d12" strokeWidth="1.5" />
        </svg>
      </div>
    </div>
  );
}

const confettiColors = ["#f5c451", "#fb7185", "#34d399", "#60a5fa", "#fff8e1", "#f97316"];
export function Confetti() {
  return (
    <div className="rb-confetti pointer-events-none absolute inset-x-0 top-0 h-64 overflow-hidden" aria-hidden="true">
      {Array.from({ length: 26 }, (_, i) => (
        <span key={i} style={{ left: `${(i * 37) % 100}%`, background: confettiColors[i % confettiColors.length], animationDelay: `${(i % 7) * 0.08}s`, ["--dx"]: `${((i * 53) % 90) - 45}px` }} />
      ))}
    </div>
  );
}

async function whoAmI(slug) {
  let phone = null;
  let endpoint = null;
  try {
    phone = localStorage.getItem(`rb_wa_${slug}`);
  } catch {}
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration("/r/");
      endpoint = (await reg?.pushManager.getSubscription())?.endpoint || null;
    }
  } catch {}
  return { phone, endpoint };
}

const dayFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export default function WheelCard({ slug, shopName, onlyOffer = null }) {
  const [cfg, setCfg] = useState(null); // null = loading, false = nothing to show
  const [me, setMe] = useState(null);
  const [result, setResult] = useState(null);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const cardRef = useRef(null);
  const reduced = useRef(false);

  const check = useCallback(
    async (scroll) => {
      const id = await whoAmI(slug);
      if (!id.phone && !id.endpoint) return setMe(null);
      const res = await fetch("/api/offers/wheel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, ...id, spin: false }) }).catch(() => null);
      if (!res?.ok) return setMe(null);
      const json = await res.json().catch(() => ({}));
      setMe(id);
      if (json.result) {
        setResult(json.result);
        setRevealed(true);
      }
      if (scroll) setTimeout(() => cardRef.current?.scrollIntoView({ behavior: reduced.current ? "auto" : "smooth", block: "center" }), 250);
    },
    [slug]
  );

  useEffect(() => {
    reduced.current = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || false;
    let alive = true;
    fetch(`/api/offers/wheel?slug=${encodeURIComponent(slug)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        // On an offer page, show the wheel only when it belongs to that offer.
        const show = j.active && (!onlyOffer || j.offerId === onlyOffer);
        setCfg(show ? j : false);
        if (show) check(false);
      })
      .catch(() => alive && setCfg(false));
    const joined = () => check(true);
    window.addEventListener("rb:joined", joined);
    return () => {
      alive = false;
      window.removeEventListener("rb:joined", joined);
    };
  }, [slug, check, onlyOffer]);

  if (!cfg) return null;
  const unlocked = Boolean(me);

  async function spin() {
    if (busy || spinning || !me) return;
    setBusy(true);
    setErr("");
    const res = await fetch("/api/offers/wheel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, ...me, spin: true }) }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setErr(json?.error || "Couldn’t spin. Please try again.");
    if (json.soldOut) return setCfg((c) => ({ ...c, soldOut: true }));
    const r = json.result;
    const idx = Math.max(0, cfg.prizes.findIndex((p) => p.id === r.prize.id));
    const seg = 360 / cfg.prizes.length;
    const jitter = (Math.random() - 0.5) * seg * 0.55;
    setResult(r);
    if (json.already) return setRevealed(true);
    setSpinning(true);
    setRotation(360 * 6 + (360 - (idx + 0.5) * seg) + jitter);
    setTimeout(() => {
      setSpinning(false);
      setRevealed(true);
    }, reduced.current ? 500 : 4800);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(result.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  }

  return (
    <section ref={cardRef} className="relative mt-8 overflow-hidden rounded-3xl bg-gradient-to-b from-[#2a1d10] via-[#3b2410] to-[#1c1209] px-5 pt-6 pb-7 text-center text-amber-50 shadow-xl ring-1 ring-amber-400/30" aria-label="Spin and win">
      {revealed && result && !result.used && <Confetti />}
      <p className="text-xs font-bold tracking-[0.25em] text-amber-300 uppercase">Spin &amp; Win</p>
      <h2 className="mt-1 text-xl font-bold">{revealed && result ? "🎉 You won!" : "Spin for a surprise"}</h2>
      {!revealed && <p className="mt-1 line-clamp-2 text-sm text-amber-100/80">{cfg.title}</p>}

      <div className="mt-5">
        <Wheel prizes={cfg.prizes} rotation={rotation} spinning={spinning} dim={!unlocked && !revealed} reduced={reduced.current} />
      </div>

      {revealed && result ? (
        <div className="rb-pop mt-6 rounded-2xl bg-gradient-to-br from-amber-200 to-amber-400 p-5 text-stone-900 shadow-lg">
          <p className="text-sm font-medium">{shopName} gives you</p>
          <p className="mt-1 text-3xl font-extrabold tracking-tight">{result.prize.label}</p>
          {result.code ? (
            <button type="button" onClick={copy} className="mx-auto mt-4 flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 font-mono text-lg font-bold tracking-widest text-amber-200" aria-label={`Your code ${result.code}. Tap to copy.`}>
              {result.code}
              <span className="font-sans text-xs font-medium tracking-normal text-amber-100/80">{copied ? "Copied" : "Copy"}</span>
            </button>
          ) : (
            <p className="mx-auto mt-4 w-fit rounded-xl bg-stone-900 px-4 py-2.5 text-base font-bold text-amber-200">✓ Won {dayFmt.format(new Date(result.wonAt || Date.now()))}</p>
          )}
          <p className="mt-3 text-sm">
            {result.used ? "This prize has been used." : `Show ${result.code ? "this code" : "this screen"} at ${shopName} before ${dayFmt.format(new Date(result.expiresAt))}.`}
          </p>
          <p className="mt-1 text-xs text-stone-700">Take a screenshot so you don’t lose it.</p>
        </div>
      ) : (
        <div className="mt-6">
          {cfg.soldOut ? (
            <p className="rounded-2xl bg-white/10 p-4 text-sm">All the prizes have been claimed. Thank you for joining in!</p>
          ) : unlocked ? (
            <button type="button" onClick={spin} disabled={busy || spinning} className="w-full rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 px-6 py-4 text-lg font-extrabold text-stone-900 shadow-lg active:scale-[0.98] disabled:opacity-70">
              {spinning ? "Good luck…" : busy ? "…" : "🎡 SPIN NOW"}
            </button>
          ) : (
            <p className="rounded-2xl bg-white/10 p-4 text-sm">
              🔒{" "}
              {onlyOffer ? (
                <a href={`/r/${slug}/offers`} className="font-semibold text-amber-200 underline">
                  Follow {shopName} for offers
                </a>
              ) : (
                <>Follow {shopName} for offers (above)</>
              )}{" "}
              to unlock your free spin.
            </p>
          )}
          {err && (
            <p className="mt-3 text-sm text-red-300" role="alert">
              {err}
            </p>
          )}
        </div>
      )}
      <p className="mt-5 text-[11px] leading-relaxed text-amber-100/60">
        Free to play · no purchase needed · one spin per person. Every spin wins a discount, valid {cfg.useDays} day{cfg.useDays === 1 ? "" : "s"} at {shopName}.
      </p>
    </section>
  );
}

/**
 * For the owner: how the wheel looks to customers, drawn live from the prizes
 * they are typing, with a "try a spin" button. Nothing is saved or counted.
 */
export function WheelPreview({ prizes, shopName, useDays = 7, codeMode = "auto", ownCode = "", inPage = false }) {
  const list = prizes.map((p, i) => ({ id: `p${i}`, label: String(p.label || "").trim() || `Prize ${i + 1}`, weight: Math.max(1, Number(p.count) || 1) }));
  const sig = list.map((p) => p.label).join("|");
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [won, setWon] = useState(null);
  const reduced = useRef(false);
  useEffect(() => {
    reduced.current = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || false;
  }, []);
  useEffect(() => setWon(null), [sig]); // new prizes: start again

  function spin() {
    if (spinning) return;
    setWon(null);
    let r = Math.random() * list.reduce((a, p) => a + p.weight, 0);
    let idx = 0;
    for (const [i, p] of list.entries()) {
      r -= p.weight;
      if (r < 0) {
        idx = i;
        break;
      }
    }
    const seg = 360 / list.length;
    const jitter = (Math.random() - 0.5) * seg * 0.55;
    setSpinning(true);
    setRotation((cur) => (Math.floor(cur / 360) + 7) * 360 + (360 - (idx + 0.5) * seg) + jitter);
    setTimeout(() => {
      setSpinning(false);
      setWon(list[idx]);
    }, reduced.current ? 500 : 4800);
  }

  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-[#2a1d10] via-[#3b2410] to-[#1c1209] px-4 pt-5 pb-6 text-center text-amber-50 shadow-lg ring-1 ring-amber-400/30">
      {won && <Confetti />}
      {!inPage && <p className="mx-auto w-fit rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-amber-100">👁 Preview: this is how customers see it</p>}
      <p className={`${inPage ? "" : "mt-3 "}text-xs font-bold tracking-[0.25em] text-amber-300 uppercase`}>Spin &amp; Win</p>
      <h3 className="mt-1 text-lg font-bold">{won ? "🎉 You won!" : "Spin for a surprise"}</h3>
      <div className="mt-4">
        <Wheel prizes={list} rotation={rotation} spinning={spinning} dim={false} reduced={reduced.current} />
      </div>
      {won ? (
        <div className="rb-pop mt-5 rounded-2xl bg-gradient-to-br from-amber-200 to-amber-400 p-4 text-stone-900 shadow-lg">
          <p className="text-sm font-medium">{shopName} gives you</p>
          <p className="mt-1 text-2xl font-extrabold tracking-tight">{won.label}</p>
          {codeMode === "none" ? (
            <p className="mx-auto mt-3 w-fit rounded-xl bg-stone-900 px-4 py-2 text-base font-bold text-amber-200">✓ Won today</p>
          ) : (
            <p className="mx-auto mt-3 w-fit rounded-xl bg-stone-900 px-4 py-2 font-mono text-base font-bold tracking-widest text-amber-200">{codeMode === "own" ? ownCode || "YOURCODE" : "SW-AB12CD"}</p>
          )}
          <p className="mt-2 text-xs">
            {codeMode === "none" ? "Customers show this screen to you." : codeMode === "own" ? "Every winner sees your code." : "A different code is made for every customer."} Valid {useDays} day{useDays === 1 ? "" : "s"}.
          </p>
        </div>
      ) : null}
      <button type="button" onClick={spin} disabled={spinning} className="mt-5 w-full rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 px-6 py-3.5 text-base font-extrabold text-stone-900 shadow-lg active:scale-[0.98] disabled:opacity-70">
        {spinning ? "Good luck…" : won ? "🎡 Try again" : "🎡 Try a spin"}
      </button>
      <p className="mt-3 text-[11px] text-amber-100/70">{inPage ? "Customers who tap your offer can try this." : "Only a preview: nothing is saved or counted."}</p>
    </div>
  );
}
