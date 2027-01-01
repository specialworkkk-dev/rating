"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { dominantColor, loadBannerFont, loadImage, photoFromFile, photoIssues } from "@/lib/bannerAssets";
import { drawBanner } from "@/lib/bannerCanvas";
import BannerPostTab from "./BannerPostTab";
import { buildCaption } from "@/lib/bannerCaption";
import { categoryById, CATEGORIES, LAYOUTS, makePalette, OCCASIONS, PALETTES, paletteById, PACK_TEMPLATES, SIZES, suggestBadge, TEMPLATES, templateById } from "@/lib/bannerConfig";
import { PACKS } from "@/lib/addons";

const PREFS_KEY = "rb_banner_prefs";
const LOOK_LABELS = { bold: "Bold", elegant: "Elegant", neon: "Neon", pastel: "Pastel", pop: "Pop", minimal: "Minimal", glass: "Frosted glass", sun: "Sunburst", aurora: "Aurora", memphis: "Memphis", deco: "Art deco", waves: "Waves", synth: "Retro night", editorial: "Editorial (Swiss)", zen: "Zen (Japan)", soft: "Soft studio (Korea)", y2k: "Y2K", street: "Street", vintage: "Vintage poster", bauhaus: "Bauhaus", d3: "3D", gold3d: "3D", blueprint: "Blueprint", halftone: "Comic", kraft: "Kraft paper", chalk: "Chalkboard", bokeh: "Bokeh lights", stripes: "Retro stripes", topo: "Topo map", brutal: "Boxed (neo-brutal)", party: "Party" };
const lookLabel = (look) => (look.startsWith("in-") ? "🇮🇳 Indian designs" : LOOK_LABELS[look] || look);
const LOOK_GROUPS = [...new Set(TEMPLATES.map((t) => lookLabel(t.look)))]
  .map((label) => ({
    label,
    items: TEMPLATES.map((t, index) => ({ ...t, index })).filter((t) => lookLabel(t.look) === label),
  }))
  .sort((a, b) => Number(b.label.startsWith("🇮🇳")) - Number(a.label.startsWith("🇮🇳"))); // the Indian designs come first
const dateFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const dayLabel = (iso) => (iso ? dateFmt.format(new Date(`${iso}T12:00:00+05:30`)) : null);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const CTA_IDEAS = ["Order now", "Book now", "Visit us today", "Call now", "Shop now", "Enrol now", "Join today"];
const BADGE_IDEAS = ["20% OFF", "50% OFF", "BUY 1 GET 1", "FREE", "FLAT ₹100 OFF", "SPECIAL OFFER"];

/** A first guess at the business type from the shop's name. */
function guessCategory(name) {
  const n = String(name || "").toLowerCase();
  const rules = [
    ["food", /cafe|café|restaurant|bakery|sweet|pizza|food|kitchen|biryani|dhaba|snack|juice|ice ?cream|tea|coffee|bistro/],
    ["beauty", /salon|beauty|parlou?r|spa|hair|makeup|barber|nail|glow/],
    ["health", /clinic|dental|dentist|hospital|pharma|medical|care|lab|physio|diagnostic/],
    ["fitness", /gym|fitness|yoga|crossfit|zumba|sports/],
    ["education", /class|academy|institute|coaching|tuition|school|study|learn/],
    ["services", /garage|repair|service|auto|car wash|electric|plumb|cleaning/],
    ["shop", /store|mart|boutique|fashion|mobile|shop|collection|jewel|gift|electronics/],
  ];
  return rules.find(([, re]) => re.test(n))?.[0] || "general";
}

function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

// Thumbnails are drawn one at a time, a few milliseconds per frame, so the page never freezes.
const thumbQueue = [];
let thumbPumping = false;
function enqueueThumb(job) {
  thumbQueue.push(job);
  if (thumbPumping) return;
  thumbPumping = true;
  requestAnimationFrame(pumpThumbs);
}
function pumpThumbs() {
  const t0 = performance.now();
  while (thumbQueue.length && performance.now() - t0 < 8) thumbQueue.shift()();
  if (thumbQueue.length) requestAnimationFrame(pumpThumbs);
  else thumbPumping = false;
}

// Thumbnails already drawn are kept (up to 100), so coming back to a tab shows them at once.
const thumbCache = new Map();
const THUMB_CACHE_MAX = 100;
const objIds = new WeakMap();
let objSeq = 0;
const idOf = (o) => {
  if (!o) return 0;
  if (!objIds.has(o)) objIds.set(o, ++objSeq);
  return objIds.get(o);
};
const thumbKey = (o) => JSON.stringify({ ...o, photo: idOf(o.photo), logo: idOf(o.logo) });

/** A small preview of one layout, drawn with the owner's own offer. Drawn small, only when on screen, after a short pause. */
function Thumb({ layout, over = {}, opts, rev, ready, selected, onPick, label, locked = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let alive = true;
    let timer = null;
    const o = { ...opts, qrUrl: null, ...over, layout };
    const key = thumbKey(o) + (ready ? "+f" : "-f"); // a thumbnail drawn before the fonts loaded is never reused
    const paint = (src) => {
      el.width = src.width;
      el.height = src.height;
      el.getContext("2d").drawImage(src, 0, 0);
    };
    const cached = thumbCache.get(key);
    if (cached) {
      thumbCache.delete(key);
      thumbCache.set(key, cached); // most recently used
      paint(cached);
      return;
    }
    const draw = () => {
      if (!alive) return;
      try {
        const full = SIZES[opts.size] || SIZES.story;
        drawBanner(el, { ...o, scale: 220 / full.w });
        const copy = document.createElement("canvas");
        copy.width = el.width;
        copy.height = el.height;
        copy.getContext("2d").drawImage(el, 0, 0);
        thumbCache.set(key, copy);
        if (thumbCache.size > THUMB_CACHE_MAX) thumbCache.delete(thumbCache.keys().next().value);
      } catch {}
    };
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        timer = setTimeout(() => enqueueThumb(draw), 200);
      },
      { rootMargin: "300px" }
    );
    io.observe(el);
    return () => {
      alive = false;
      clearTimeout(timer);
      io.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rev, layout, ready]);
  return (
    <button type="button" onClick={onPick} aria-pressed={selected} className={`group relative flex flex-col items-center gap-1 rounded-xl p-1.5 ${selected ? "bg-stone-900" : "bg-stone-100 hover:bg-stone-200"}`}>
      <canvas ref={ref} width={220} height={391} className="h-auto w-full rounded-md bg-stone-300" />
      {locked && (
        <span className="absolute top-2.5 right-2.5 grid size-5 place-items-center rounded-full bg-black/60 text-[10px]" aria-label="Premium">
          🔒
        </span>
      )}
      <span className={`text-[11px] font-medium ${selected ? "text-white" : "text-stone-700"}`}>{label}</span>
    </button>
  );
}

const field = "mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand-500";
const chip = (on) => `rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap ${on ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`;

/**
 * The banner editor: pick a layout, add the shop's own photo, edit the words, pick colours.
 * The banner redraws live in this browser; Download / Share give a PNG.
 */
export default function BannerEditor({ text, endsOn, code, shopSlug, shopName, logoUrl, offerPhotoUrl, showBrand = true, phone = null, instagramUrl = null, facebookUrl = null, packs = [], followQr = true, onClose }) {
  const canvasRef = useRef(null);
  const drag = useRef(null);
  const prefs = useMemo(() => (typeof window === "undefined" ? {} : loadPrefs()), []);

  const [tab, setTab] = useState("templates");
  const [size, setSize] = useState(prefs.size && SIZES[prefs.size] ? prefs.size : "story");
  const [layout, setLayout] = useState(prefs.layout && LAYOUTS.some((l) => l.id === prefs.layout) ? prefs.layout : "hero");
  // A design from a pack the shop doesn't own is not restored (it would block Download and Share).
  const savedTpl = prefs.tpl && templateById(prefs.tpl) && (!templateById(prefs.tpl).pack || packs.includes(templateById(prefs.tpl).pack)) ? prefs.tpl : null;
  const [look, setLook] = useState((savedTpl || !prefs.tpl) && prefs.look ? prefs.look : "classic");
  const [tplId, setTplId] = useState(savedTpl);
  const [category, setCategory] = useState(() => (prefs.category ? prefs.category : guessCategory(shopName)));
  const [pal, setPal] = useState(() => (savedTpl ? { id: "tpl", palette: templateById(savedTpl).palette } : (prefs.pal?.id !== "tpl" && prefs.pal) || { id: categoryById(prefs.category || guessCategory(shopName)).palette }));
  const [photo, setPhoto] = useState(null);
  const [photoPos, setPhotoPos] = useState({ zoom: 1, x: 0, y: 0 });
  const [brighten, setBrighten] = useState(false);
  const [issues, setIssues] = useState([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [logo, setLogo] = useState(null);
  const [logoColor, setLogoColor] = useState(null);
  const [headline, setHeadline] = useState(text || "");
  const cat0 = categoryById(category);
  const [badgeText, setBadgeText] = useState(() => suggestBadge(text, cat0.badge));
  const [cta, setCta] = useState(cat0.cta);
  const touched = useRef({ badge: false, cta: false });
  const [validOn, setValidOn] = useState(endsOn || "");
  const [codeOn, setCodeOn] = useState(Boolean(code));
  const [codeText, setCodeText] = useState(code || "");
  const [qrOn, setQrOn] = useState(followQr);
  const [fontReady, setFontReady] = useState(false);
  const [msg, setMsg] = useState("");
  const [rev, setRev] = useState(0);
  // The live preview is drawn only as large as it is shown; downloads and shares are drawn full size.
  const boxRef = useRef(null);
  const warm = useRef({ canvas: null, opts: null });
  const [box, setBox] = useState(null);
  const [dpr, setDpr] = useState(1);

  // The caption for Instagram / Facebook / WhatsApp: written for the owner, and theirs to edit.
  const [captionKind, setCaptionKind] = useState("instagram");
  const [caption, setCaption] = useState("");
  const captionEdited = useRef(false);
  const autoCaption = useMemo(
    () =>
      buildCaption({
        kind: captionKind,
        headline: headline.trim(),
        shopName,
        categoryId: category,
        code: codeOn ? codeText.trim() : "",
        endsLabel: dayLabel(validOn),
        phone,
        link: typeof window === "undefined" || !followQr ? "" : `${window.location.origin}/r/${shopSlug}/offers?from=${captionKind}`,
      }),
    [captionKind, headline, shopName, category, codeOn, codeText, validOn, phone, shopSlug, followQr]
  );
  useEffect(() => {
    if (!captionEdited.current) setCaption(autoCaption);
  }, [autoCaption]);

  // Load the font, the shop's logo and (if there is one) the offer's photo.
  useEffect(() => {
    let alive = true;
    loadBannerFont().then(() => alive && setFontReady(true));
    if (logoUrl) {
      loadImage(logoUrl, { cors: true }).then((img) => {
        if (!alive || !img) return;
        setLogo(img);
        setLogoColor(dominantColor(img));
      });
    }
    if (offerPhotoUrl) {
      loadImage(offerPhotoUrl, { cors: true }).then((img) => {
        if (!alive || !img) return;
        setPhoto((p) => p || img);
        try {
          setIssues(photoIssues(img).issues);
        } catch {}
      });
    }
    return () => {
      alive = false;
    };
  }, [logoUrl, offerPhotoUrl]);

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

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ size, layout, look, tpl: tplId, category, pal: pal.id === "logo" || pal.id === "custom" ? pal : { id: pal.id } }));
    } catch {}
  }, [size, layout, look, tplId, category, pal]);

  const palette = useMemo(() => {
    if (pal.id === "tpl") return pal.palette;
    if (pal.id === "custom") return makePalette(pal.base, "Your colour");
    if (pal.id === "logo") return makePalette(pal.base, "Logo colour");
    return paletteById(pal.id);
  }, [pal]);

  const opts = useMemo(
    () => ({
      size,
      layout,
      look,
      category,
      palette,
      photo,
      photoPos,
      brighten,
      logo,
      shopName,
      headline: headline.trim() || "Your offer appears here",
      badge: badgeText.trim(),
      cta: cta.trim(),
      validTill: dayLabel(validOn),
      code: codeOn && codeText.trim() ? codeText.trim() : null,
      qrUrl: followQr && qrOn && shopSlug && typeof window !== "undefined" ? `${window.location.origin}/r/${shopSlug}/offers` : null,
      showBrand,
    }),
    [size, layout, look, category, palette, photo, photoPos, brighten, logo, shopName, headline, badgeText, cta, validOn, codeOn, codeText, qrOn, shopSlug, showBrand, followQr]
  );

  // Measure the preview area (also when a laptop window is resized).
  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setBox((b) => (b && Math.abs(b.w - r.width) < 1 && Math.abs(b.h - r.height) < 1 ? b : { w: r.width, h: r.height }));
      setDpr(Math.min(window.devicePixelRatio || 1, 2));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // On-screen size: the same as before (as big as fits, never bigger than the real picture).
  const full = SIZES[size] || SIZES.story;
  const fit = box ? Math.max(0.05, Math.min(1, box.w / full.w, box.h / full.h)) : 0.3;
  // Pixels actually drawn for the preview: what the screen can show (at most 2x sharp), and at most about 1 million pixels.
  const previewScale = Math.min(1, Math.max(0.2, Math.ceil(Math.min(fit * dpr, Math.sqrt(1000000 / (full.w * full.h))) * 20) / 20));

  // Redraw the banner whenever anything changes.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (canvasRef.current) {
        try {
          drawBanner(canvasRef.current, { ...opts, scale: previewScale });
        } catch (e) {
          console.error("[banner] draw failed:", e);
        }
      }
      setRev((r) => r + 1);
    });
    return () => cancelAnimationFrame(id);
  }, [opts, fontReady, previewScale]);

  // Free the remembered thumbnails when the editor closes.
  useEffect(() => () => thumbCache.clear(), []);

  // Once you pause, the full-size picture is prepared quietly, so Download / Share answer at once.
  useEffect(() => {
    if (!fontReady) return;
    const w = warm.current;
    let timer = null;
    let idle = null;
    const run = () => {
      try {
        if (!w.canvas) w.canvas = document.createElement("canvas");
        drawBanner(w.canvas, opts);
        w.opts = opts;
      } catch {
        w.opts = null;
      }
    };
    timer = setTimeout(() => {
      if (window.requestIdleCallback) idle = window.requestIdleCallback(run, { timeout: 3000 });
      else run();
    }, 900);
    return () => {
      clearTimeout(timer);
      if (idle && window.cancelIdleCallback) window.cancelIdleCallback(idle);
    };
  }, [opts, fontReady]);
  useEffect(() => {
    const w = warm.current;
    return () => {
      if (w.canvas) {
        w.canvas.width = 0;
        w.canvas = null;
      }
    };
  }, []);

  const changeCategory = (id) => {
    const next = categoryById(id);
    const prev = categoryById(category);
    setCategory(id);
    if (!tplId) setPal({ id: next.palette });
    if (!touched.current.cta || cta === prev.cta) {
      setCta(next.cta);
      touched.current.cta = false;
    }
    if (!touched.current.badge || badgeText === prev.badge) {
      setBadgeText(suggestBadge(headline, next.badge));
      touched.current.badge = false;
    }
  };

  const applyTemplate = (t) => {
    setLayout(t.layout);
    setLook(t.look);
    setPal({ id: "tpl", palette: t.palette });
    setTplId(t.id);
    setMsg(""); // e.g. the "pack is locked" note from the last design
  };
  const applyOccasion = (o) => {
    setHeadline(o.headline);
    setBadgeText(o.badge);
    setCta(o.cta);
    touched.current = { badge: true, cta: true };
  };
  const pickColour = (next) => {
    setPal(next);
    setTplId(null);
  };

  async function pickPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoBusy(true);
    setMsg("");
    try {
      const img = await photoFromFile(file);
      const res = photoIssues(img);
      setPhoto(img);
      setPhotoPos({ zoom: 1, x: 0, y: 0 });
      setIssues(res.issues);
      setBrighten(res.dark);
    } catch (err) {
      setMsg(err.message || "Couldn’t use that photo");
    } finally {
      setPhotoBusy(false);
    }
  }

  // Drag the banner to move the photo (while the Photo tab is open).
  const onPointerDown = (e) => {
    if (tab !== "photo" || !photo) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, pos: photoPos };
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const r = e.currentTarget.getBoundingClientRect();
    setPhotoPos({
      ...d.pos,
      x: clamp(d.pos.x - ((e.clientX - d.x) / (r.width * 0.4)) * 1, -1, 1),
      y: clamp(d.pos.y - ((e.clientY - d.y) / (r.height * 0.4)) * 1, -1, 1),
    });
  };
  const endDrag = () => {
    drag.current = null;
  };

  const canvasToBlob = (canvas) =>
    new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn’t save the banner"))), "image/png"));
  // The finished picture at full size: the one prepared in the background if it is current, else drawn now.
  async function finalCanvas(sizeId = size) {
    const w = warm.current;
    if (sizeId === size && w.canvas && w.opts === opts) return w.canvas;
    setMsg("Preparing your picture…");
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    const c = document.createElement("canvas");
    drawBanner(c, { ...opts, size: sizeId });
    setMsg("");
    return c;
  }
  const toBlob = async () => canvasToBlob(await finalCanvas());
  const fileName = `offer-${shopSlug || "banner"}-${size}.png`;

  // A template from a premium pack can be previewed by anyone, but only shops that have the pack can save or share it.
  const lockedPack = (() => {
    const pk = templateById(tplId)?.pack;
    return pk && !packs.includes(pk) ? PACKS.find((p) => p.id === pk) : null;
  })();
  const lockMsg = lockedPack ? `🔒 This design is part of the ${lockedPack.label} pack (premium). Pick another style, or ask us to switch the pack on.` : "";

  // The picture would say "Your offer appears here" if the words were empty, so it is not saved or shared until there are words.
  const noWords = () => {
    if (headline.trim()) return false;
    setTab("text");
    setMsg("Write what the poster should say first (the box below), then download or share.");
    return true;
  };

  async function download() {
    if (lockedPack) return setMsg(lockMsg);
    if (noWords()) return;
    setMsg("");
    try {
      const blob = await toBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function share() {
    if (lockedPack) return setMsg(lockMsg);
    if (noWords()) return;
    setMsg("");
    try {
      const blob = await toBlob();
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file] });
          return;
        } catch (e) {
          if (e?.name === "AbortError") return;
        }
      }
      await download();
      setMsg("Saved to your phone. Open WhatsApp, Instagram or Facebook and pick it from your gallery.");
    } catch (err) {
      setMsg(err.message);
    }
  }

  // WhatsApp Status wants a tall 9:16 picture, so this always shares the Story size, whatever size is on screen.
  async function shareStatus() {
    if (lockedPack) return setMsg(lockMsg);
    if (noWords()) return;
    setMsg("");
    try {
      const blob = await canvasToBlob(await finalCanvas("story"));
      const name = `status-${shopSlug || "banner"}.png`;
      const file = new File([blob], name, { type: "image/png" });
      const caption = headline.trim().slice(0, 200);
      if (navigator.canShare?.({ files: [file] })) {
        setMsg("In the menu that opens, choose WhatsApp, then “My status”.");
        try {
          await navigator.share({ files: [file], text: caption });
          return;
        } catch (e) {
          if (e?.name === "AbortError") return;
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setMsg("Saved. Now open WhatsApp → Status → the + button, and pick this picture.");
    } catch (err) {
      setMsg(err.message);
    }
  }

  const tabs = [
    ["templates", "Templates"],
    ["layout", "Layout"],
    ["photo", "Photo"],
    ["text", "Text"],
    ["style", "Style"],
    ["post", "Post"],
  ];
  const noPhotoLayout = layout === "type";

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-stone-950 text-white" role="dialog" aria-modal="true" aria-label="Banner editor">
      <header className="flex shrink-0 items-center gap-2 px-3 py-2">
        <button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-sm font-semibold hover:bg-white/10" aria-label="Close">
          ✕ Close
        </button>
        <p className="flex-1 text-center text-sm font-semibold">Banner editor</p>
        <div className="w-[5.5rem]" aria-hidden="true" />
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Live preview */}
        <div className="relative flex min-h-0 flex-1 items-center justify-center p-3">
          <div ref={boxRef} className="absolute inset-3 flex items-center justify-center">
            <canvas
              ref={canvasRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              style={{ width: `${full.w * fit}px`, height: `${full.h * fit}px`, flex: "none", touchAction: tab === "photo" && photo ? "none" : "auto" }}
              className={`rounded-xl shadow-2xl ring-1 ring-white/10 ${tab === "photo" && photo ? "cursor-grab" : ""}`}
              aria-label="Banner preview"
            />
          </div>
        </div>

        {/* Controls */}
        <div className="flex max-h-[44dvh] shrink-0 flex-col overflow-hidden rounded-t-2xl bg-white text-ink md:max-h-none md:w-[24rem] md:rounded-none">
          <div className="flex shrink-0 gap-1 overflow-x-auto border-b border-stone-100 p-1.5" role="tablist" aria-label="Banner controls">
            {tabs.map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`flex-1 rounded-lg px-1.5 py-2 text-[13px] font-semibold whitespace-nowrap ${tab === id ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100"}`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
            {tab === "templates" && (
              <>
                <div>
                  <p className="text-xs font-medium text-muted">1. Pick the words (optional)</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {OCCASIONS.map((o) => (
                      <button key={o.id} type="button" onClick={() => applyOccasion(o)} className={chip(headline === o.headline)}>
                        {o.emoji} {o.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] text-muted">Fills in the offer text, sticker and button. You can change every word in the Text tab.</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted">2. Pick a style</p>
                  {LOOK_GROUPS.map((g) => (
                    <div key={g.label} className="mt-2">
                      <p className="text-[11px] font-semibold tracking-wide text-stone-500 uppercase">{g.label}</p>
                      <div className="mt-1 grid grid-cols-3 gap-1.5">
                        {g.items.map((t) => (
                          <Thumb
                            key={t.id}
                            layout={t.layout}
                            over={{ look: t.look, palette: t.palette }}
                            label={t.label}
                            opts={opts}
                            rev={rev}
                            ready={fontReady}
                            selected={tplId === t.id}
                            onPick={() => applyTemplate(t)}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <div>
                  <p className="text-xs font-medium text-muted">3. Premium packs 🔒</p>
                  {PACKS.map((pk) => {
                    const owned = packs.includes(pk.id);
                    return (
                      <div key={pk.id} className="mt-2 rounded-2xl bg-amber-50 p-2 ring-1 ring-amber-200">
                        <p className="flex items-center gap-2 px-1 text-[11px] font-bold tracking-wide text-amber-900 uppercase">
                          {pk.label} pack
                          <span className={`rounded-full px-2 py-0.5 text-[10px] ${owned ? "bg-emerald-100 text-emerald-800" : "bg-amber-200 text-amber-900"}`}>{owned ? "✓ Yours" : "🔒 Premium"}</span>
                        </p>
                        <p className="mt-1 px-1 text-[11px] text-stone-600">{owned ? pk.blurb : `${pk.blurb} You can preview them; to download or share, ask us to switch the pack on.`}</p>
                        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                          {PACK_TEMPLATES.filter((t) => t.pack === pk.id).map((t) => (
                            <Thumb key={t.id} layout={t.layout} over={{ look: t.look, palette: t.palette }} label={t.label} locked={!owned} opts={opts} rev={rev} ready={fontReady} selected={tplId === t.id} onPick={() => applyTemplate(t)} />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {tab === "layout" && (
              <>
                <div>
                  <p className="text-xs font-medium text-muted">Size</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {Object.entries(SIZES).map(([k, s]) => (
                      <button key={k} type="button" onClick={() => setSize(k)} className={chip(size === k)} aria-pressed={size === k}>
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted">Design</p>
                  <div className="mt-1 grid grid-cols-4 gap-1.5 md:grid-cols-3">
                    {LAYOUTS.map((l) => (
                      <Thumb key={l.id} layout={l.id} label={l.label} opts={opts} rev={rev} ready={fontReady} selected={layout === l.id} onPick={() => setLayout(l.id)} />
                    ))}
                  </div>
                </div>
              </>
            )}

            {tab === "photo" && (
              <>
                {noPhotoLayout && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">The “Text only” design doesn’t show a photo. Pick another design to use one.</p>}
                {!photo ? (
                  <div className="space-y-2">
                    <label className={`flex cursor-pointer flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-stone-300 p-5 text-center hover:bg-stone-50 ${photoBusy ? "pointer-events-none opacity-60" : ""}`}>
                      <span className="text-3xl" aria-hidden="true">
                        📷
                      </span>
                      <span className="text-sm font-semibold">{photoBusy ? "Loading…" : "Add your photo"}</span>
                      <span className="text-xs text-muted">A clear, bright photo of your product, food or shop works best.</span>
                      <input type="file" accept="image/*" onChange={pickPhoto} className="hidden" />
                    </label>
                    <p className="text-xs text-muted">No photo? The banner still looks finished: it shows a coloured panel with a picture for your kind of business.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <label className="cursor-pointer rounded-lg bg-stone-100 px-3 py-2 text-xs font-semibold hover:bg-stone-200">
                        📷 Change photo
                        <input type="file" accept="image/*" onChange={pickPhoto} className="hidden" />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setPhoto(null);
                          setIssues([]);
                          setBrighten(false);
                        }}
                        className="rounded-lg px-3 py-2 text-xs font-semibold text-stone-600 hover:bg-stone-100"
                      >
                        Remove
                      </button>
                    </div>
                    {[
                      ["Zoom", "zoom", 1, 3, 0.02],
                      ["Move left / right", "x", -1, 1, 0.02],
                      ["Move up / down", "y", -1, 1, 0.02],
                    ].map(([label, key, min, max, step]) => (
                      <label key={key} className="block">
                        <span className="text-xs font-medium text-muted">{label}</span>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          step={step}
                          value={photoPos[key]}
                          onChange={(e) => setPhotoPos((p) => ({ ...p, [key]: Number(e.target.value) }))}
                          className="mt-1 block w-full accent-stone-900"
                        />
                      </label>
                    ))}
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={brighten} onChange={(e) => setBrighten(e.target.checked)} className="size-4 accent-stone-900" />
                      ✨ Brighten the photo
                    </label>
                    <p className="text-xs text-muted">Tip: you can also drag the banner to move the photo.</p>
                    {issues.map((i) => (
                      <p key={i.id} className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
                        ⚠️ {i.text}
                      </p>
                    ))}
                  </div>
                )}
                {offerPhotoUrl && !photo && <p className="text-xs text-muted">Your offer’s photo couldn’t be used here, so please add it from your phone.</p>}
              </>
            )}

            {tab === "text" && (
              <>
                <label className="block">
                  <span className="text-xs font-medium text-muted">Offer (main text)</span>
                  <textarea value={headline} onChange={(e) => setHeadline(e.target.value.slice(0, 200))} rows={3} className={field} />
                  <span className="mt-0.5 block text-right text-[11px] text-muted tabular-nums">{headline.length}/200</span>
                </label>
                <div>
                  <label className="block">
                    <span className="text-xs font-medium text-muted">Offer sticker (leave empty to hide)</span>
                    <input
                      value={badgeText}
                      onChange={(e) => {
                        touched.current.badge = true;
                        setBadgeText(e.target.value.toUpperCase().slice(0, 24));
                      }}
                      className={field}
                      placeholder="e.g. 20% OFF"
                    />
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {[...new Set([suggestBadge(headline, categoryById(category).badge), ...BADGE_IDEAS])].map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => {
                          touched.current.badge = true;
                          setBadgeText(b);
                        }}
                        className={chip(badgeText === b)}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block">
                    <span className="text-xs font-medium text-muted">Button text (leave empty to hide)</span>
                    <input
                      value={cta}
                      onChange={(e) => {
                        touched.current.cta = true;
                        setCta(e.target.value.slice(0, 28));
                      }}
                      className={field}
                      placeholder="e.g. Order now"
                    />
                  </label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {[...new Set([categoryById(category).cta, ...CTA_IDEAS])].map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => {
                          touched.current.cta = true;
                          setCta(b);
                        }}
                        className={chip(cta === b)}
                      >
                        {b}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block">
                  <span className="text-xs font-medium text-muted">Valid till (optional)</span>
                  <input type="date" value={validOn} onChange={(e) => setValidOn(e.target.value)} className={field} />
                </label>
                <div>
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={codeOn} onChange={(e) => setCodeOn(e.target.checked)} className="size-4 accent-stone-900" />
                    Show a code to bring to the counter
                  </label>
                  {codeOn && (
                    <input
                      value={codeText}
                      onChange={(e) => setCodeText(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20))}
                      className={`${field} font-mono uppercase`}
                      aria-label="Counter code"
                      placeholder="e.g. DIWALI-4821"
                    />
                  )}
                </div>
                {followQr && (
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" checked={qrOn} onChange={(e) => setQrOn(e.target.checked)} className="size-4 accent-stone-900" />
                    Add a QR code (customers scan it to follow your offers)
                  </label>
                )}
              </>
            )}

            {tab === "post" && (
              <BannerPostTab
                caption={caption}
                onCaption={(v) => {
                  captionEdited.current = true;
                  setCaption(v);
                }}
                kind={captionKind}
                onKind={(k) => {
                  captionEdited.current = false;
                  setCaptionKind(k);
                }}
                onReset={() => {
                  captionEdited.current = false;
                  setCaption(autoCaption);
                }}
                headline={headline}
                shopSlug={shopSlug}
                instagramUrl={instagramUrl}
                facebookUrl={facebookUrl}
                setMsg={setMsg}
              />
            )}
            {tab === "style" && (
              <>
                <div>
                  <p className="text-xs font-medium text-muted">Your business</p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {CATEGORIES.map((c) => (
                      <button key={c.id} type="button" onClick={() => changeCategory(c.id)} className={chip(category === c.id)} aria-pressed={category === c.id}>
                        {c.emoji} {c.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1 text-[11px] text-muted">Sets the colours, the button words and the picture used when there’s no photo.</p>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted">Colours</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {PALETTES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => pickColour({ id: p.id })}
                        aria-label={p.label}
                        title={p.label}
                        aria-pressed={pal.id === p.id}
                        className={`size-9 rounded-full ring-2 ring-offset-2 ${pal.id === p.id ? "ring-stone-900" : "ring-transparent"}`}
                        style={{ background: `linear-gradient(135deg, ${p.bg1}, ${p.bg2})` }}
                      >
                        <span className="block size-3 translate-x-5 translate-y-1 rounded-full ring-2 ring-white" style={{ background: p.accent }} />
                      </button>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {logoColor && (
                      <button type="button" onClick={() => pickColour({ id: "logo", base: logoColor })} className={chip(pal.id === "logo")}>
                        <span className="mr-1 inline-block size-2.5 rounded-full align-middle" style={{ background: logoColor }} /> Match my logo
                      </button>
                    )}
                    <label className={`${chip(pal.id === "custom")} flex cursor-pointer items-center gap-1.5`}>
                      Pick a colour
                      <input
                        type="color"
                        value={pal.base || "#e8590c"}
                        onChange={(e) => pickColour({ id: "custom", base: e.target.value })}
                        className="size-5 cursor-pointer rounded border-0 bg-transparent p-0"
                      />
                    </label>
                  </div>
                </div>
                {showBrand && <p className="text-[11px] text-muted">A small “Made with Review Booster” line is added at the bottom of the banner.</p>}
              </>
            )}
          </div>
        </div>
      </div>

      <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-white/10 bg-stone-950 px-3 py-3">
        {lockedPack && !msg && <p className="w-full text-center text-xs text-amber-200">{lockMsg}</p>}
        {msg && <p className="w-full text-center text-xs text-white/80">{msg}</p>}
        <button type="button" onClick={shareStatus} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] py-3 text-sm font-semibold text-[#06260f]">
          <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
            <path d="M12.04 2a9.93 9.93 0 0 0-8.5 15.07L2 22l5.1-1.5A9.94 9.94 0 1 0 12.04 2Zm5.8 14.13c-.25.7-1.43 1.34-1.97 1.4-.5.06-1.13.08-1.82-.12a16.7 16.7 0 0 1-1.65-.61c-2.9-1.25-4.78-4.17-4.92-4.37-.14-.2-1.17-1.56-1.17-2.97s.74-2.1 1-2.39c.26-.29.57-.36.76-.36h.55c.18 0 .42-.07.65.5.25.58.83 2 .9 2.15.07.14.12.31.02.5-.1.2-.15.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.3-.12.58.17.29.75 1.24 1.62 2.01 1.11 1 2.05 1.3 2.34 1.45.29.14.46.12.63-.07.17-.2.72-.84.91-1.13.19-.29.38-.24.65-.14.26.1 1.68.8 1.97.94.29.15.48.22.55.34.07.12.07.7-.18 1.4Z" />
          </svg>
          Share to WhatsApp Status
        </button>
        <button type="button" onClick={download} className="flex-1 rounded-xl bg-white py-3 text-sm font-semibold text-ink">
          ⬇ Download
        </button>
        <button type="button" onClick={share} className="flex-1 rounded-xl bg-brand-500 py-3 text-sm font-semibold text-white">
          📤 Share
        </button>
      </footer>
    </div>
  );
}
