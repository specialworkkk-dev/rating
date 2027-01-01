"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import BoostCover from "@/components/BoostCover";
import DealsPager, { PageSizes } from "@/components/DealsPager";
import HereToday from "@/components/HereToday";
import LkLari from "@/components/look/LkLari";
import OwnerProductCard from "@/components/OwnerProductCard";
import SpeakProduct from "@/components/SpeakProduct";
import { btnPrimary, btnSecondary, card, inputClass } from "@/components/ui";
import { dayDiff, fmtRs } from "@/lib/dealsBillingCore";
import { suggestCategory } from "@/lib/categoryHint";
import { categoryById, DEAL_CATEGORIES, DEAL_CATEGORY_IDS, istToday, PAGE_SIZE_START, PAGE_SIZES, pageSlice, typedPriceBox, workOutPrices } from "@/lib/dealsCore";
import { fmtWeekday } from "@/lib/dealsHours";
import { findPlace, ROUGH_M } from "@/lib/placeCore";
import { ownerError } from "@/lib/ownerErrors";
import { withPhotoImage } from "@/lib/readPhoto";
import { soldToday } from "@/lib/todayCore";
import { THUMB_PX } from "@/lib/thumbCore";
import { whatsappDigits, whatsappLink } from "@/lib/vendorMessage";

class PhotoReadError extends Error {}

// A failed request (phone offline, server unreachable). Other errors are shown as they are, never as "no internet".
const isNetworkError = (err) => err instanceof TypeError && /fetch|network|load failed|connection/i.test(err.message || "");

async function shrinkPhoto(file, max = 900) {
  let opened = false;
  return withPhotoImage(file, (img) => {
    opened = true;
    // The app shows photos at most ~450 px wide (about 900 px on a sharp screen): bigger only makes every customer wait.
    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;
    if (!(w0 > 0 && h0 > 0)) throw new PhotoReadError("unreadable");
    const scale = Math.min(1, max / Math.max(w0, h0));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w0 * scale));
    canvas.height = Math.max(1, Math.round(h0 * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new PhotoReadError("unreadable");
    ctx.fillStyle = "#fff"; // a see-through PNG would turn black as a JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    // WebP is about a third smaller than JPEG at the same look; a phone that can't make one answers with PNG, so fall back to JPEG.
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (webp) => (webp && webp.type === "image/webp" ? resolve(webp) : canvas.toBlob((jpg) => (jpg ? resolve(jpg) : reject(new PhotoReadError("unreadable"))), "image/jpeg", 0.8)),
        "image/webp",
        0.78
      )
    );
  }).catch((err) => {
    throw opened ? err : new PhotoReadError("unreadable"); // the reader's own message is in English
  });
}

const fill = (text, vars) => Object.entries(vars).reduce((t, [k, v]) => t.replaceAll(`{${k}}`, v), text);
const mapUrl = (l) => `https://www.google.com/maps?q=${l.lat},${l.lng}`;
const inr = (n) => (n == null ? "" : `₹${Number(n).toLocaleString("en-IN")}`);
const LOCALE = { en: "en-IN", hi: "hi-IN", gu: "gu-IN" };
const perLang = (opts) => Object.fromEntries(Object.entries(LOCALE).map(([l, loc]) => [l, new Intl.DateTimeFormat(loc, opts)]));
const END_FMT = perLang({ day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const DUE_FMT = perLang({ day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
// Set when something was saved here. The other tabs' pages are kept by the browser for a short while, so coming back
// can show the list as it was before the change: the screen then asks for fresh data once.
let savedSinceLoad = false;
// What is being typed in "Add a product" is kept outside the screen: the screen starts again when fresh data arrives (a new
// day, a product added from another phone), and the words typed must survive that.
let draft = null; // { who, f, photo, defaultEnds, at }
let lastSent = null; // the last "add" not yet answered for sure: a second try carries the same id, so it can't add the product twice
const DRAFT_MS = 3_600_000;
// The open page of each list and how many products it holds, kept for the same reason. The number is also remembered on the phone.
let openPages = null; // { who, live, ended }
let pickedSize = null;
const SIZE_KEY = "dl_page_size";
const sameName = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
/** Whether a saved product carries the figures that are in the boxes. */
function sameFigures(d, f) {
  const want = workOutPrices(f);
  return !want.error && (d.oldPrice ?? null) === want.oldPrice && (d.newPrice ?? null) === want.newPrice && (d.percent ?? null) === want.percent && istToday(new Date(d.endsAt)) === f.endsOn && (d.category || "") === (f.category || "");
}
const FEE_TONE = { ok: "bg-emerald-50 ring-emerald-200 text-emerald-900", soon: "bg-amber-50 ring-amber-300 text-amber-900", today: "bg-amber-50 ring-amber-300 text-amber-900", late: "bg-red-50 ring-red-300 text-red-900" };

const ZERO = { likes: 0, shares: 0, clicks: 0 };
const sumStats = (deals) => deals.reduce((t, d) => ({ likes: t.likes + (d.stats?.likes || 0), shares: t.shares + (d.stats?.shares || 0), clicks: t.clicks + (d.stats?.clicks || 0) }), { ...ZERO });

/** ❤️ likes · ↗ shares · 👆 clicks of one product (or of all). Each is one person once (a click or share: once a day). */
function Stats({ s = ZERO, w, big = false }) {
  const items = [
    ["❤️", s.likes, w.dlStatLikes],
    ["↗️", s.shares, w.dlStatShares],
    ["👆", s.clicks, w.dlStatClicks],
  ];
  return (
    <ul className={`flex flex-wrap gap-x-4 gap-y-1 ${big ? "mt-1 text-base" : "mt-1 text-xs"} font-bold text-stone-800`} aria-label={w.dlStatTitle}>
      {items.map(([icon, n, label]) => (
        <li key={label} title={label}>
          <span aria-hidden="true">{icon}</span> <span className="font-medium text-stone-600 capitalize">{label}</span> {n || 0}
        </li>
      ))}
    </ul>
  );
}

function Msg({ m }) {
  if (!m) return null;
  return (
    <p role={m.type === "error" ? "alert" : "status"} className={`rounded-xl px-3 py-2 text-sm ${m.type === "error" ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"}`}>
      {m.text}
    </p>
  );
}

/** Location setup, "x of N used", the add-a-product form and the list. */
/** "Today 42 opened your shop, 6 asked for directions, 3 called", then today / yesterday / 7 days / 30 days in a small table. */
function NumbersCard({ n, w }) {
  const rows = [
    [w.dlNumToday, n.today],
    [w.dlNumYest, n.yesterday],
    [w.dlNum7, n.week],
    [w.dlNum30, n.month],
  ];
  return (
    <section className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200" data-testid="numbers-card" aria-label={w.dlNumTitle}>
      <p className="text-xs font-semibold tracking-wide text-stone-600 uppercase">{w.dlNumTitle}</p>
      {n.today.open + n.today.directions + n.today.call > 0 ? (
        <p className="text-base leading-snug font-bold text-ink" data-testid="numbers-today">{fill(w.dlNumSentence, { a: n.today.open, b: n.today.directions, c: n.today.call })}</p>
      ) : (
        <p className="text-sm text-stone-700" data-testid="numbers-today">{w.dlNumNone}</p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm tabular-nums">
          <thead>
            <tr className="text-xs text-stone-600">
              <th className="py-1 pr-2 font-semibold" />
              <th className="px-1 py-1 text-right align-bottom font-semibold"><span className="block" aria-hidden="true">👀</span>{w.dlNumOpen}</th>
              <th className="px-1 py-1 text-right align-bottom font-semibold"><span className="block" aria-hidden="true">🧭</span>{w.dlNumDir}</th>
              <th className="py-1 pl-1 text-right align-bottom font-semibold"><span className="block" aria-hidden="true">📞</span>{w.dlNumCall}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, v], i) => (
              <tr key={label} className={`border-t border-stone-100 ${i === 0 ? "font-bold" : ""}`}>
                <th className="py-1.5 pr-1 font-semibold" scope="row">{label}</th>
                <td className="px-1 py-1.5 text-right">{v.open}</td>
                <td className="px-1 py-1.5 text-right">{v.directions}</td>
                <td className="py-1.5 pl-1 text-right">{v.call}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">{w.dlNumHint}</p>
    </section>
  );
}

export default function DealsManager({ limit, initialDeals, initialLocation, initialShopPhoto = null, guideOn = false, initialLandmark = "", initialEntrance = null, initialPhone = null, initialHours = { open: "", close: "", closedDay: "" }, numbers = null, slots = null, initialEnded = [], canUploadPhoto, defaultEnds, minEnds, maxEnds, maxDays, price, bill, fee = null, w, lang = "en", slug = null, lari = null, categories = DEAL_CATEGORIES, defaultCategory = "", supportPhone = "", shopName = "", newChips = false, boost = null, holdTill = null, look = false }) {
  // Through a shop's password link the calls carry the shop's link name instead of an owner login.
  const hx = slug ? { "x-deals-slug": slug } : {};
  const jsonH = { "Content-Type": "application/json", ...hx };
  // A password changed or switched off by the admin while the page is open: start from the password box again.
  const api = async (url, opts = {}) => {
    const res = await fetch(url, opts);
    if (res.ok && opts.method && opts.method !== "GET") savedSinceLoad = savedHere.current = true;
    if (res.status === 401) {
      if (slug) location.reload();
      else location.href = "/app/login"; // the owner's sign-in ran out while the page was open
    }
    return res;
  };
  // What the owner reads when something goes wrong: in their language, never a raw browser message.
  const failText = (err) => (err instanceof PhotoReadError ? w.dlPhotoRead : isNetworkError(err) ? w.dlNoNet : err.message);
  // The server answers in English: in Hindi and Gujarati the owner gets the same thing said in their words.
  const httpMsg = (res, json, fallback) => {
    if (json?.code === "boost_hold" && json.till) return fill(w.bstCovHold, { d: END_FMT[lang].format(new Date(`${json.till}T12:00:00+05:30`)) }); // the last product a boost needs
    const plain = res.status === 429 ? w.dlTooMany : res.status === 413 || res.status >= 500 ? fallback : null;
    if (!json?.error) return plain || fallback;
    return lang === "en" ? json.error : ownerError(json.error, w) || plain || fallback;
  };
  const [deals, setDeals] = useState(initialDeals);
  const [bank, setBank] = useState(slots?.photos || []); // the product photos this shop stores (only while the admin has photo slots on)
  const [showBank, setShowBank] = useState(false);
  const [ended, setEnded] = useState(initialEnded); // recently ended products the owner can put back
  const [upMsg, setUpMsg] = useState(null);
  const [pageSize, setPageSize] = useState(() => pickedSize || PAGE_SIZE_START);
  const [loc, setLoc] = useState(initialLocation);
  const [editingLoc, setEditingLoc] = useState(!initialLocation);
  const [locDraft, setLocDraft] = useState(initialLocation || { lat: "", lng: "", area: "", address: "" });
  const [locMsg, setLocMsg] = useState(null);
  const [locating, setLocating] = useState(false);
  const stopLooking = useRef(null); // ends the search for the place that is going on
  const [rough, setRough] = useState(false); // the phone could only place the shop roughly
  const [locDenied, setLocDenied] = useState(false); // the phone said no to the location (lari wala: step-by-step help and "ask us to set it" appear)
  const [savingLoc, setSavingLoc] = useState(false);
  const [phone, setPhone] = useState(initialPhone || ""); // the shop's phone number for the "Call" button (optional; only in the password-link app: initialPhone is null elsewhere)
  const [savedPhone, setSavedPhone] = useState(initialPhone || "");
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneMsg, setPhoneMsg] = useState(null);
  const [hours, setHours] = useState(initialHours); // opening hours (optional): { open, close, closedDay } as typed
  const [savedHours, setSavedHours] = useState(initialHours);
  const [savingHours, setSavingHours] = useState(false);
  const [hoursMsg, setHoursMsg] = useState(null);
  const [front, setFront] = useState(initialShopPhoto); // photo of the shop front (url)
  const [frontBusy, setFrontBusy] = useState(false);
  const [frontMsg, setFrontMsg] = useState(null);
  const [landmark, setLandmark] = useState(initialLandmark); // one line to find the shop (optional; only while the admin has the walk preview on)
  const [savedLandmark, setSavedLandmark] = useState(initialLandmark);
  const [savingLm, setSavingLm] = useState(false);
  const [lmMsg, setLmMsg] = useState(null);
  const [entrance, setEntrance] = useState(initialEntrance); // small photo of the entrance (url)
  const [entBusy, setEntBusy] = useState(false);
  const [entMsg, setEntMsg] = useState(null);
  const needFront = canUploadPhoto && !front; // products need the shop photo first, so customers can recognise the shop

  // Lari wala only, and only while the admin has it on: the category most of this shop's products have is already chosen (still one tap to change).
  const startCategory = lari?.cat && DEAL_CATEGORY_IDS.includes(defaultCategory) ? defaultCategory : "";
  const blank = { name: "", oldPrice: "", newPrice: "", percent: "", endsOn: defaultEnds, category: startCategory };
  const catName = (c) => c[lang] || c.en;
  const who = slug || "owner";
  // Where the form starts: empty, or what was typed a moment ago on the screen this one replaced.
  const [start] = useState(() => {
    const kept = draft && draft.who === who && Date.now() - draft.at < DRAFT_MS ? draft : null;
    if (!kept) return { f: blank, photo: null, added: false };
    const f = { ...kept.f };
    if (f.endsOn === kept.defaultEnds || f.endsOn < minEnds || f.endsOn > maxEnds) f.endsOn = defaultEnds;
    // The product whose answer was lost is in the list after all: it was added, so the form is empty again.
    const sent = lastSent?.who === who ? lastSent : null;
    const added = Boolean(sent && initialDeals.some((d) => sameName(d.name, f.name) && (d.imageUrl || null) === (kept.photo?.url || null) && sameFigures(d, f) && sameName(sent.name, f.name)));
    return added ? { f: blank, photo: null, added } : { f, photo: kept.photo, added };
  });
  // Lari wala only: the product lists come a page at a time. A shop owner's own page shows them all, as before.
  const paged = Boolean(slug);
  const [pages, setPages] = useState(() => {
    const kept = openPages?.who === who ? openPages : { who, live: 1, ended: 1 };
    return start.added ? { ...kept, live: 1 } : kept;
  });
  useEffect(() => {
    openPages = pages;
  }, [pages]);
  useEffect(() => {
    let n = 0;
    try {
      n = Number(localStorage.getItem(SIZE_KEY));
    } catch {}
    if (PAGE_SIZES.includes(n)) setPageSize((pickedSize = n));
  }, []);
  const liveTop = useRef(null);
  const endedTop = useRef(null);
  const toNewest = () => setPages((p) => ({ ...p, live: 1 })); // a product just added or put back is at the top of the first page
  function pickSize(n) {
    setPageSize((pickedSize = n));
    setPages((p) => ({ ...p, live: 1, ended: 1 }));
    try {
      localStorage.setItem(SIZE_KEY, String(n));
    } catch {}
  }
  // The buttons are under the list: the new page is shown from its top.
  function turnPage(which, n, top) {
    setPages((p) => ({ ...p, [which]: n }));
    requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
  }
  const [f, setF] = useState(start.f);
  const [photo, setPhoto] = useState(start.photo); // { url, preview }
  useEffect(() => {
    if (start.added) lastSent = null;
  }, [start]);
  useEffect(() => {
    draft = { who, f, photo, defaultEnds, at: Date.now() };
  }, [who, f, photo, defaultEnds]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(start.added ? { type: "ok", text: w.dlAdded } : null);
  const [removing, setRemoving] = useState(null);
  const [removeErr, setRemoveErr] = useState(null); // { id, text }: said on the product itself, where the owner is looking
  const [photoMsg, setPhotoMsg] = useState(null); // said beside the photo button: the form's own message is far below it
  const freshSoon = useRef(null); // ask for fresh data: the screen may not show what is really saved
  const savedHere = useRef(false); // this very screen did the saving, so it already shows it
  const router = useRouter();
  useEffect(() => {
    // Fresh data, but only once the internet is really there: a refresh that fails would replace this screen with the "no internet" page.
    let stop = false;
    let busy = false;
    const refresh = async (done) => {
      if (busy || stop) return;
      busy = true;
      const there = await fetch("/icons/icon-192.png", { method: "HEAD", cache: "no-store" }).then((r) => r.ok, () => false);
      busy = false;
      if (!there || stop) return;
      done();
      router.refresh();
    };
    // A screen left open overnight has yesterday's days on it ("keep for tomorrow" would only keep until tonight).
    let askedFor = minEnds; // once per new day, also on a phone whose date is wrong
    let stale = false; // a lost answer, or a change made on another phone
    const check = () => {
      if (stale) return refresh(() => (stale = false));
      if (savedSinceLoad && !savedHere.current) return refresh(() => (savedSinceLoad = false));
      const today = istToday();
      if (document.visibilityState === "visible" && today !== minEnds && today !== askedFor) refresh(() => (askedFor = today));
    };
    check();
    freshSoon.current = () => {
      stale = true;
      check();
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    return () => {
      stop = true;
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
    };
  }, [minEnds, router]);

  const rupees = (paise) => fmtRs(paise);
  // What this product will cost: each day from today to the last day, at the shop's price.
  const planDays = /^\d{4}-\d{2}-\d{2}$/.test(f.endsOn) ? dayDiff(minEnds, f.endsOn) + 1 : 0;
  const planOk = price > 0 && planDays >= 1 && planDays <= maxDays;
  const daysLeft = (d) => {
    const n = dayDiff(istToday(), istToday(new Date(d.endsAt))) + 1;
    return n <= 1 ? w.dlLastDay : n === 2 ? w.dlDayLeft1 : fill(w.dlDaysLeft, { n: n - 1 });
  };
  const slotsOn = Boolean(slots?.on);
  const slotsFull = slotsOn && bank.length >= slots.limit;
  const used = deals.length;
  const shownCount = deals.filter((d) => !d.hidden).length; // after the admin lowers the limit, only the newest ones reach customers
  const full = used >= limit;
  // The same sums the server does when saving, shown while the owner types, so nobody has to work out a percentage.
  const typedPrice = ["oldPrice", "newPrice", "percent"].some((k) => String(f[k]).trim() !== "");
  const suggested = lari?.cat ? suggestCategory(f.name, newChips) : ""; // lari wala only: a guess from the name, offered as one tap
  const calc = typedPrice ? workOutPrices(f) : null;
  const calcOk = calc && !calc.error ? calc : null;
  const calcBad = calc?.error && calc.code !== "none" ? w[`dlE_${calc.code}`] : null;
  const workedOut = (k) => (calcOk && String(f[k]).trim() === "" && calcOk[k] != null ? String(calcOk[k]) : null); // a box the owner left empty that we filled in

  function useMyLocation() {
    setLocMsg(null);
    if (!navigator.geolocation) return setLocMsg({ type: "error", text: w.dlNoGeo });
    setLocating(true);
    stopLooking.current?.();
    // The pin decides every customer's distance: the GPS is read for some seconds and the best reading is used.
    stopLooking.current = findPlace(navigator.geolocation, {
      goodM: 8,
      waitMs: 12_000,
      onDone: (r) => {
        const off = Number.isFinite(r.acc) ? r.acc : 0;
        setLocDraft((d) => ({ ...d, lat: Math.round(r.lat * 1e5) / 1e5, lng: Math.round(r.lng * 1e5) / 1e5 }));
        setLocating(false);
        setLocDenied(false);
        setRough(off > ROUGH_M);
        // A phone indoors, or a computer, can be a kilometre off: say so, so the shop isn't put in the wrong street.
        setLocMsg(off > ROUGH_M ? { type: "error", text: fill(w.dlRough, { m: Math.ceil(off / 50) * 50 }) } : { type: "ok", text: w.dlGot });
      },
      onFail: (code) => {
        setLocating(false);
        setLocDenied(code === 1);
        setLocMsg({ type: "error", text: code === 1 ? w.dlBlocked : w.dlFail });
      },
    });
  }
  // "Cancel", or leaving the page, ends the search: a late answer must not change the place.
  const placeFormOpen = !loc || editingLoc;
  useEffect(() => {
    if (!placeFormOpen) return;
    return () => {
      stopLooking.current?.();
      setLocating(false);
    };
  }, [placeFormOpen]);

  async function saveLocation(e) {
    e.preventDefault();
    setSavingLoc(true);
    setLocMsg(null);
    try {
      const res = await api("/api/dashboard/deals/location", { method: "PUT", headers: jsonH, body: JSON.stringify(locDraft) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(httpMsg(res, json, w.dlUpFail));
      setLoc(json.location);
      setLocDraft(json.location);
      setEditingLoc(false);
      setLocMsg({ type: "ok", text: w.dlSavedLoc });
    } catch (err) {
      setLocMsg({ type: "error", text: failText(err) });
    } finally {
      setSavingLoc(false);
    }
  }

  async function savePhone(e) {
    e.preventDefault();
    setSavingPhone(true);
    setPhoneMsg(null);
    try {
      const res = await api("/api/dashboard/deals/phone", { method: "PUT", headers: jsonH, body: JSON.stringify({ phone }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(httpMsg(res, json, w.dlUpFail));
      setPhone(json.phone);
      setSavedPhone(json.phone);
      setPhoneMsg({ type: "ok", text: json.phone ? w.dlPhoneSaved : w.dlPhoneCleared });
    } catch (err) {
      setPhoneMsg({ type: "error", text: failText(err) });
    } finally {
      setSavingPhone(false);
    }
  }

  async function saveHours(e, clear = false) {
    e?.preventDefault();
    const body = clear ? { open: "", close: "", closedDay: "" } : hours;
    if (!clear && (!hours.open || !hours.close) && (hours.open || hours.close || hours.closedDay !== "")) return setHoursMsg({ type: "error", text: w.dlHoursBoth });
    setSavingHours(true);
    setHoursMsg(null);
    try {
      const res = await api("/api/dashboard/deals/hours", { method: "PUT", headers: jsonH, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(httpMsg(res, json, w.dlUpFail));
      const next = json.hours ? { open: json.hours.open, close: json.hours.close, closedDay: json.hours.closedDay == null ? "" : json.hours.closedDay } : { open: "", close: "", closedDay: "" };
      setHours(next);
      setSavedHours(next);
      setHoursMsg({ type: "ok", text: json.hours ? w.dlHoursSaved : w.dlHoursCleared });
    } catch (err) {
      setHoursMsg({ type: "error", text: failText(err) });
    } finally {
      setSavingHours(false);
    }
  }

  async function saveLandmark(e) {
    e?.preventDefault?.();
    setSavingLm(true);
    setLmMsg(null);
    try {
      const res = await api("/api/dashboard/deals/landmark", { method: "PUT", headers: jsonH, body: JSON.stringify({ landmark }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(httpMsg(res, json, w.dlUpFail));
      const v = json.landmark || "";
      setLandmark(v);
      setSavedLandmark(v);
      setLmMsg({ type: "ok", text: v ? w.dlLmSaved : w.dlLmCleared });
    } catch (err) {
      setLmMsg({ type: "error", text: failText(err) });
    } finally {
      setSavingLm(false);
    }
  }

  async function pickEntrance(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setEntBusy(true);
    setEntMsg(null);
    try {
      const small = await shrinkPhoto(file, 800);
      const body = new FormData();
      body.append("file", new File([small], small.type === "image/webp" ? "entrance.webp" : "entrance.jpg", { type: small.type }));
      const res = await api("/api/dashboard/deals/entrance-photo", { method: "POST", headers: hx, body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(httpMsg(res, json, w.dlPhotoFail));
      setEntrance(json.url);
      setEntMsg({ type: "ok", text: w.dlEntSaved });
    } catch (err) {
      setEntMsg({ type: "error", text: failText(err) });
    } finally {
      setEntBusy(false);
    }
  }

  async function removeEntrance() {
    setEntBusy(true);
    setEntMsg(null);
    try {
      const res = await api("/api/dashboard/deals/entrance-photo", { method: "DELETE", headers: hx });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(httpMsg(res, json, w.dlPhotoFail));
      setEntrance(null);
      setEntMsg({ type: "ok", text: w.dlEntRemoved });
    } catch (err) {
      setEntMsg({ type: "error", text: failText(err) });
    } finally {
      setEntBusy(false);
    }
  }

  async function pickFront(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFrontBusy(true);
    setFrontMsg(null);
    try {
      const small = await shrinkPhoto(file, 1200);
      const body = new FormData();
      body.append("file", new File([small], small.type === "image/webp" ? "shop.webp" : "shop.jpg", { type: small.type }));
      const res = await api("/api/dashboard/deals/shop-photo", { method: "POST", headers: hx, body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(httpMsg(res, json, w.dlPhotoFail));
      setFront(json.url);
      setFrontMsg({ type: "ok", text: w.dlFrontSaved });
    } catch (err) {
      setFrontMsg({ type: "error", text: failText(err) });
    } finally {
      setFrontBusy(false);
    }
  }

  async function discardPhoto(p) {
    if (!p?.url) return;
    api("/api/dashboard/deals/image", { method: "DELETE", headers: jsonH, body: JSON.stringify({ url: p.url }) }).catch(() => {});
  }

  async function pickPhoto(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoMsg(null);
    setUploading(true);
    try {
      const small = await shrinkPhoto(file);
      const body = new FormData();
      body.append("file", new File([small], small.type === "image/webp" ? "product.webp" : "product.jpg", { type: small.type }));
      const thumb = await shrinkPhoto(file, THUMB_PX).catch(() => null); // the small copy lists show; the photo goes up without it if this fails
      if (thumb) body.append("thumb", new File([thumb], thumb.type === "image/webp" ? "thumb.webp" : "thumb.jpg", { type: thumb.type }));
      const res = await api("/api/dashboard/deals/image", { method: "POST", headers: hx, body });
      const json = await res.json().catch(() => ({}));
      if (json.code === "slots_full") {
        if (json.slots?.photos) setBank(json.slots.photos);
        throw new Error(fill(w.dlSlotsFull, { n: json.slots?.limit ?? slots?.limit }));
      }
      if (!res.ok) throw new Error(httpMsg(res, json, w.dlPhotoFail));
      discardPhoto(photo);
      setPhoto({ url: json.url });
    } catch (err) {
      setPhotoMsg({ type: "error", text: failText(err) });
    } finally {
      setUploading(false);
    }
  }

  async function add(e) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      // The same name and photo sent again after no clear answer: the same id, even if a price was corrected in between.
      const imageUrl = photo?.url || null;
      const key = JSON.stringify([f.name.trim().toLowerCase(), imageUrl]);
      if (lastSent?.who !== who || lastSent.key !== key) lastSent = { who, key, name: f.name, id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, unsure: false };
      const again = lastSent.unsure;
      lastSent.unsure = true;
      const res = await api("/api/dashboard/deals", { method: "POST", headers: jsonH, body: JSON.stringify({ ...f, imageUrl, requestId: lastSent.id }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status < 500 && lastSent) lastSent.unsure = false; // the server said no: nothing was added
        if (res.status === 409) freshSoon.current?.(); // full: perhaps filled from another phone, so show what is really there
        if (json.code === "need_front") {
          setFront(null); // this page was opened before the rule: show the shop photo box
          throw new Error(w.dlFrontNeed);
        }
        if (json.code === "slots_full") {
          if (json.slots?.photos) setBank(json.slots.photos);
          throw new Error(fill(w.dlSlotsFull, { n: json.slots?.limit ?? slots?.limit }));
        }
        throw new Error(httpMsg(res, json, w.dlUpFail));
      }
      if (json.slots?.photos) setBank(json.slots.photos);
      setShowBank(false);
      lastSent = null;
      setDeals((d) => [json.deal, ...d.filter((x) => x.id !== json.deal.id)]);
      toNewest();
      // The first try had arrived after all, so the server answered with that product: put the corrected figures on it.
      const fix = again && !sameFigures(json.deal, f) ? await updateDeal(json.deal, { oldPrice: f.oldPrice, newPrice: f.newPrice, percent: f.percent, endsOn: f.endsOn, category: f.category }) : null;
      setF(blank);
      setPhoto(null);
      setMsg(fix ? { type: "error", text: fix } : { type: "ok", text: w.dlAdded });
      window.dispatchEvent(new Event("dl-product-saved")); // the password-link page may now ask to put the app on the phone
    } catch (err) {
      setMsg({ type: "error", text: failText(err) });
      if (isNetworkError(err)) {
        toNewest();
        freshSoon.current?.(); // it may have arrived although the answer was lost
      }
    } finally {
      setSaving(false);
    }
  }

  async function remove(d) {
    if (!window.confirm(fill(w.dlConfirmRm, { name: d.name }))) return;
    setRemoving(d.id);
    setRemoveErr(null);
    try {
      const res = await api(`/api/dashboard/deals/${d.id}`, { method: "DELETE", headers: hx });
      const rj = await res.json().catch(() => ({}));
      if (!res.ok && res.status !== 404) throw new Error(httpMsg(res, rj, w.dlRmFail)); // 404: it is gone already
      if (rj.slots?.photos) {
        setBank(rj.slots.photos); // the freed slot shows at once
        // An earlier photo picked for the new product may have just gone with the product that owned it: don't keep a dead picture.
        if (photo?.reused && !rj.slots.photos.some((p) => p.url === photo.url)) setPhoto(null);
      }
      setDeals((all) => all.filter((x) => x.id !== d.id));
      setEnded((all) => all.filter((x) => x.id !== d.id));
      if (ended.some((x) => x.id === d.id)) freshSoon.current?.(); // only the newest ended ones are listed: the next one comes up
    } catch (err) {
      setRemoveErr({ id: d.id, text: failText(err) });
    } finally {
      setRemoving(null);
    }
  }

  // For the small one-tap changes: { json } when it worked, else { error } in the owner's words.
  async function put(url, body) {
    try {
      const res = await api(url, { method: "PUT", headers: jsonH, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (res.ok) return { json };
      if (res.status === 404 || res.status === 403) freshSoon.current?.(); // removed on another phone, or switched off by the admin
      return { error: httpMsg(res, json, w.dlUpFail) };
    } catch (err) {
      if (isNetworkError(err)) freshSoon.current?.(); // it may have been saved although the answer was lost
      return { error: failText(err) };
    }
  }
  // "I am here today": also in the place form, if it is open, so saving that form can't put the old pin back.
  const placed = (p) => {
    setLoc(p);
    setLocDraft((d) => (editingLoc ? { ...d, lat: p.lat, lng: p.lng } : p));
  };
  const hereCard = lari?.here && loc ? <HereToday w={w} lang={lang} loc={loc} landmark={savedLandmark} look={look} put={put} onPlace={placed} /> : null;

  // New prices and/or a new last day for a product (or an ended one put back). Resolves to an error text, or null when it worked.
  async function updateDeal(d, body) {
    setUpMsg(null);
    try {
      const res = await api(`/api/dashboard/deals/${d.id}`, { method: "PUT", headers: jsonH, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 404 || res.status === 409) freshSoon.current?.(); // removed or changed on another phone
        return httpMsg(res, json, w.dlUpFail);
      }
      const next = { ...json.deal, stats: d.stats, ...(lari?.sold ? {} : { soldOn: undefined }) };
      if (ended.some((x) => x.id === d.id)) toNewest(); // put back: it moves to the top of the running ones
      setEnded((all) => all.filter((x) => x.id !== d.id));
      setDeals((all) => (all.some((x) => x.id === d.id) ? all.map((x) => (x.id === d.id ? next : x)) : [next, ...all]));
      setUpMsg({ type: "ok", text: fill(w.dlUpdated, { name: d.name }) });
      return null;
    } catch (err) {
      if (isNetworkError(err)) freshSoon.current?.(); // the change may have been saved although the answer was lost
      return failText(err);
    }
  }
  // Lari wala, when the admin has it on: one tap marks a product sold out for today, and one takes it back. Resolves like updateDeal.
  async function setSold(d, sold) {
    setUpMsg(null);
    const { json, error } = await put(`/api/dashboard/deals/${d.id}/sold`, { sold });
    if (error) return error;
    setDeals((all) => all.map((x) => (x.id === d.id ? { ...x, soldOn: json.deal.soldOn } : x)));
    return null;
  }
  const upProps = (d) => ({ lang, minEnds, maxEnds, price, categories, onSave: (body) => updateDeal(d, body), sold: lari?.sold ? { on: soldToday(d), set: (on) => setSold(d, on) } : null });

  // Lari wala, when the admin has it on: every product that ends today carries on tomorrow with the same prices, in one tap.
  const tomorrowKey = istToday(new Date(new Date(`${minEnds}T00:00:00Z`).getTime() + 86400e3));
  const keepable = lari?.keepAll && tomorrowKey <= maxEnds ? deals.filter((d) => istToday(new Date(d.endsAt)) <= minEnds) : [];
  const [keeping, setKeeping] = useState(false);
  async function keepAll() {
    setKeeping(true);
    setUpMsg(null);
    let done = 0;
    for (const d of keepable) {
      const out = await updateDeal(d, { keep: true, endsOn: tomorrowKey });
      if (out) break; // stop at the first problem (no internet, a limit): the rest can be done one by one
      done++;
    }
    setKeeping(false);
    setUpMsg(done === keepable.length ? { type: "ok", text: fill(w.dlKeepAllDone, { n: done }) } : { type: "error", text: fill(w.dlKeepAllPart, { n: done, m: keepable.length }) });
  }

  // A paid boost with nothing to show on some of its days: the products customers can see now, and the one tap that keeps them.
  const seenByCustomers = boost ? deals.filter((d) => !d.hidden).slice(0, limit).map((d) => ({ id: d.id, till: istToday(new Date(d.endsAt)) })) : [];
  async function keepForBoost(ids, till) {
    let done = 0;
    for (const id of ids) {
      const d = deals.find((x) => x.id === id);
      if (!d || (await updateDeal(d, { keep: true, endsOn: till }))) break;
      done++;
    }
    setUpMsg(null); // said by the warning box itself
    return done;
  }

  const speak = lari?.voice ? <SpeakProduct w={w} lang={lang} look={look} f={f} busy={saving} fill={(boxes) => setF((v) => ({ ...v, ...boxes }))} /> : null;
  const set = (k) => (e) => setF((v) => typedPriceBox(v, k, e.target.value));

  // Lari wala, when the admin has it on: the products come first and the one-time setup cards fold below. The cards that block adding a
  // product (the shop photo, the location) stay on top until they are done, so a new vendor still does them first.
  // The same tidy order is used for a full shop owner once the shop is set up (place saved, photo done): products first, the settings in one closed box.
  // A full owner's order is decided when the page opens, so it does not jump about while they are saving the place or the photo.
  const [readyAtStart] = useState(() => Boolean(loc) && !needFront);
  const productsFirst = lari ? Boolean(lari.first) && Boolean(loc) && !needFront : readyAtStart;
  // "1. Where is your shop?" / "2. Add a product" only make sense while setting up. Once the settings are folded away the numbers would point at nothing.
  const unnumber = (t) => (productsFirst ? String(t).replace(/^\s*\d+\s*[.)]\s*/, "") : t);
  const setupBlocks = (
    <>
      {canUploadPhoto && (
        <section className={`${card} space-y-3 ${front ? "" : "ring-2 ring-red-300"}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{w.dlFrontTitle}</h2>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${front ? "bg-emerald-50 text-emerald-800" : "bg-red-100 text-red-800"}`}>{front ? "✓" : w.dlFrontReq}</span>
          </div>
          <p className="text-sm text-muted">{w.dlFrontHint}</p>
          {front ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={front} alt="Your shop" className="aspect-[16/10] w-full rounded-2xl bg-stone-100 object-contain ring-1 ring-stone-200" />
          ) : (
            <div className="grid aspect-[16/10] w-full place-items-center rounded-2xl bg-stone-100 text-5xl text-stone-400" aria-hidden="true">🏪</div>
          )}
          <label className={`${front ? btnSecondary : btnPrimary} block cursor-pointer text-center focus-within:ring-2 focus-within:ring-brand-500`}>
            {frontBusy ? w.dlUploading : front ? w.dlFrontChange : w.dlFrontAdd}
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={pickFront} disabled={frontBusy} className="sr-only" aria-label="Photo of your shop" />
          </label>
          <Msg m={frontMsg} />
        </section>
      )}

      {(guideOn || savedLandmark || entrance) && ( // stays while something is saved, so the owner can always change or remove it
        <section className={`${card} space-y-3`} data-testid="find-us">
          <h2 className="text-lg font-bold">{w.dlFindTitle}</h2>
          <p className="text-sm text-muted">{w.dlFindHint}</p>
          <form onSubmit={saveLandmark} className="space-y-2">
            <label className="block text-sm font-medium text-stone-700">{w.dlLmLabel}
              <input type="text" maxLength={80} className={`${inputClass} mt-1`} value={landmark} placeholder={w.dlLmPh} onChange={(e) => setLandmark(e.target.value)} data-testid="landmark-input" />
            </label>
            <button disabled={savingLm || landmark.trim() === savedLandmark} className={btnPrimary} data-testid="landmark-save">{savingLm ? w.dlSaving : w.dlLmSave}</button>
          </form>
          <Msg m={lmMsg} />
          {canUploadPhoto && (
            <div className="space-y-2 border-t border-stone-200 pt-3">
              <p className="text-sm font-medium text-stone-700">{w.dlEntTitle}</p>
              {entrance && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={entrance} alt="Entrance" className="aspect-[16/10] w-full rounded-2xl bg-stone-100 object-contain ring-1 ring-stone-200" data-testid="entrance-preview" />
              )}
              <div className="flex flex-wrap gap-2">
                <label className={`${entrance ? btnSecondary : btnPrimary} cursor-pointer text-center focus-within:ring-2 focus-within:ring-brand-500`}>
                  {entBusy ? w.dlUploading : entrance ? w.dlEntChange : w.dlEntAdd}
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={pickEntrance} disabled={entBusy} className="sr-only" aria-label="Photo of the entrance" data-testid="entrance-file" />
                </label>
                {entrance && <button type="button" disabled={entBusy} onClick={removeEntrance} className={btnSecondary}>{w.dlEntRemove}</button>}
              </div>
              <Msg m={entMsg} />
            </div>
          )}
        </section>
      )}

      <section className={`${card} space-y-3`}>
        <h2 className="text-lg font-bold">{unnumber(w.dlWhere)}</h2>
        {loc && !editingLoc ? (
          <>
            <p className="text-sm text-stone-700">
              📍 <b>{loc.area}</b>
              {loc.address ? <span className="text-muted"> · {loc.address}</span> : null}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setEditingLoc(true)} className={btnSecondary}>
                {w.dlChangeLoc}
              </button>
              <a href={mapUrl(loc)} target="_blank" rel="noopener noreferrer" className={btnSecondary}>
                🗺 {w.dlCheckMap}
              </a>
            </div>
          </>
        ) : (
          <form onSubmit={saveLocation} className="space-y-3">
            <p className="text-sm text-muted">{w.dlStand}</p>
            <button type="button" onClick={useMyLocation} disabled={locating} className="w-full rounded-2xl bg-sky-600 py-3.5 text-base font-bold text-white disabled:opacity-60">
              {locating ? w.dlFinding : w.dlUseLoc}
            </button>
            {Number.isFinite(Number(locDraft.lat)) && locDraft.lat !== "" && !rough && <p className="text-xs text-emerald-700">{w.dlFound}</p>}
            <label className="block text-sm font-medium">
              {w.dlArea}
              <input className={`${inputClass} mt-1`} value={locDraft.area} onChange={(e) => setLocDraft((d) => ({ ...d, area: e.target.value }))} maxLength={60} placeholder={w.dlAreaEx} />
            </label>
            <label className="block text-sm font-medium">
              {w.dlAddress}
              <input className={`${inputClass} mt-1`} value={locDraft.address} onChange={(e) => setLocDraft((d) => ({ ...d, address: e.target.value }))} maxLength={160} placeholder={w.dlAddressEx} />
            </label>
            <div className="flex gap-2">
              <button disabled={savingLoc || locating || locDraft.lat === ""} className={btnPrimary}>
                {savingLoc ? w.dlSaving : w.dlSaveLoc}
              </button>
              {loc && (
                <button type="button" onClick={() => { setEditingLoc(false); setLocDraft(loc); setLocMsg(null); }} className={btnSecondary}>
                  {w.cancel}
                </button>
              )}
            </div>
            {locDraft.lat === "" && <p className="text-xs text-muted">{w.dlSaveLocFirst}</p>}
          </form>
        )}
        <Msg m={locMsg} />
        {lari?.loc && locDenied && (
          <div className="space-y-2 rounded-2xl bg-sky-50 px-4 py-3 text-sm text-sky-950 ring-1 ring-sky-200" data-testid="loc-help">
            <p className="font-bold">{w.dlLocHelpTitle}</p>
            <p>{w.dlLocHelp1}</p>
            <p>{w.dlLocHelp2}</p>
            <p>{w.dlLocHelp3}</p>
            {whatsappDigits(supportPhone) && (
              <a
                href={whatsappLink(supportPhone, fill(w.dlLocAskMsg, { name: shopName, link: typeof location === "undefined" ? "" : `${location.origin}/deals/${slug}` }))}
                target="_blank"
                rel="noopener noreferrer"
                className="block rounded-xl bg-emerald-700 py-2.5 text-center font-bold text-white"
                data-testid="loc-ask"
              >
                {w.dlLocAsk}
              </a>
            )}
          </div>
        )}
      </section>

      {initialPhone !== null && (
        <section className={`${card} space-y-3`} data-testid="shop-phone">
          <h2 className="text-lg font-bold">{w.dlPhoneTitle}</h2>
          <form onSubmit={savePhone} className="space-y-3">
            <p className="text-sm text-muted">{w.dlPhoneHint}</p>
            <input type="tel" inputMode="tel" autoComplete="tel" className={inputClass} value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} placeholder={w.dlPhonePh} aria-label={w.dlPhoneTitle} />
            <button disabled={savingPhone || phone.trim() === savedPhone} className={btnPrimary}>
              {savingPhone ? w.dlSaving : w.dlPhoneSave}
            </button>
          </form>
          <Msg m={phoneMsg} />
        </section>
      )}

      <section className={`${card} space-y-3`} data-testid="shop-hours">
        <h2 className="text-lg font-bold">{w.dlHoursTitle}</h2>
        <form onSubmit={saveHours} className="space-y-3">
          <p className="text-sm text-muted">{w.dlHoursHint}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-sm font-medium text-stone-700">{w.dlHoursOpen}
              <input type="time" className={`${inputClass} mt-1`} value={hours.open} onChange={(e) => setHours((h) => ({ ...h, open: e.target.value }))} data-testid="hours-open" />
            </label>
            <label className="block text-sm font-medium text-stone-700">{w.dlHoursClose}
              <input type="time" className={`${inputClass} mt-1`} value={hours.close} onChange={(e) => setHours((h) => ({ ...h, close: e.target.value }))} data-testid="hours-close" />
            </label>
            <label className="block text-sm font-medium text-stone-700">{w.dlHoursClosedDay}
              <select className={`${inputClass} mt-1`} value={hours.closedDay} onChange={(e) => setHours((h) => ({ ...h, closedDay: e.target.value }))} data-testid="hours-day">
                <option value="">{w.dlHoursNoDay}</option>
                {[0, 1, 2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{fmtWeekday(d, lang, true)}</option>)}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button disabled={savingHours || JSON.stringify(hours) === JSON.stringify(savedHours)} className={btnPrimary} data-testid="hours-save">
              {savingHours ? w.dlSaving : w.dlHoursSave}
            </button>
            {(savedHours.open || savedHours.close) && (
              <button type="button" disabled={savingHours} onClick={() => saveHours(null, true)} className={btnSecondary}>{w.dlHoursClear}</button>
            )}
          </div>
        </form>
        <Msg m={hoursMsg} />
      </section>

    </>
  );
  const addBlock = (
    <>
      <section className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">{unnumber(w.dlAdd)}</h2>
          <span className={`rounded-full px-3 py-1 text-sm font-semibold ${full ? "bg-amber-100 text-amber-900" : "bg-emerald-50 text-emerald-800"}`}>
            {fill(w.dlUsed, { a: used, b: limit })}
          </span>
        </div>
        {shownCount > limit && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900" data-testid="over-limit">{fill(w.dlOverLimit, { b: limit, n: shownCount - limit })}</p>
        )}
        {slotsOn && (
          <p className={`text-sm font-medium ${slotsFull ? "text-amber-800" : "text-stone-700"}`} data-testid="photo-slots">
            📷 {fill(w.dlSlots, { a: bank.length, b: slots.limit })}
          </p>
        )}
        {!loc ? (
          <p className="text-sm text-muted">{w.dlLocFirst}</p>
        ) : needFront ? (
          <p className="text-sm text-amber-800">{w.dlFrontNeed}</p>
        ) : full ? (
          <p className="text-sm text-amber-800">{fill(w.dlFull, { n: limit })}</p>
        ) : (
          <form onSubmit={add} className="space-y-3">
            {speak}
            <div className="flex items-center gap-3">
              {photo?.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo.url} alt="Product" className="size-28 rounded-2xl bg-stone-100 object-contain ring-1 ring-stone-200" />
              ) : (
                <div className="grid size-28 place-items-center rounded-2xl bg-stone-100 text-3xl text-stone-400" aria-hidden="true">📷</div>
              )}
              {canUploadPhoto ? (
                <div className="space-y-2">
                  <label className={`${btnSecondary} ${slotsFull ? "pointer-events-none opacity-50" : "cursor-pointer"} focus-within:ring-2 focus-within:ring-brand-500`}>
                    {uploading ? w.dlUploading : photo ? w.dlChangePhoto : w.dlAddPhoto}
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={pickPhoto} disabled={uploading || slotsFull} className="sr-only" aria-label="Product photo" />
                  </label>
                  {slotsOn && bank.length > 0 && (
                    <button type="button" onClick={() => setShowBank((v) => !v)} aria-expanded={showBank} className={`${btnSecondary} block`} data-testid="reuse-toggle">
                      {showBank ? w.dlReuseHide : w.dlReuse}
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted">{w.dlNoPhotos}</p>
              )}
            </div>
            <Msg m={photoMsg} />
            {slotsFull && <p className="text-sm text-amber-800" data-testid="slots-full">{fill(w.dlSlotsFull, { n: slots.limit })}</p>}
            {slotsOn && showBank && bank.length > 0 && (
              <div data-testid="reuse-bank">
                <p className="text-xs text-muted">{w.dlReuseHint}</p>
                <ul className="mt-1.5 grid max-h-56 grid-cols-4 gap-2 overflow-y-auto">
                  {bank.map((p) => (
                    <li key={p.url}>
                      <button
                        type="button"
                        onClick={() => {
                          if (photo?.url && photo.url !== p.url) discardPhoto(photo); // an upload not saved yet is dropped (a photo some product uses is always kept)
                          setPhoto({ url: p.url, reused: true });
                          setShowBank(false);
                        }}
                        aria-label={p.name}
                        aria-pressed={photo?.url === p.url}
                        className={`block w-full overflow-hidden rounded-xl bg-stone-100 ring-2 ${photo?.url === p.url ? "ring-emerald-600" : "ring-transparent"} focus-visible:ring-brand-500`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url} alt={p.name} loading="lazy" className="aspect-square w-full object-cover" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <label className="block text-sm font-medium">
              {w.dlName}
              <input className={`${inputClass} mt-1`} value={f.name} onChange={set("name")} maxLength={60} placeholder={w.dlNameEx} required />
            </label>
            <div>
              <p className="text-sm font-medium">{w.dlCategory}</p>
              <div className="mt-1 flex flex-wrap gap-2" role="group" aria-label={w.dlCategory}>
                {categories.map((c) => (
                  <button key={c.id} type="button" aria-pressed={f.category === c.id} onClick={() => setF((v) => ({ ...v, category: v.category === c.id ? "" : c.id }))} className={`rounded-full px-3 py-1.5 text-sm font-medium ring-1 ${f.category === c.id ? "bg-ink text-white ring-ink" : "bg-white text-stone-700 ring-stone-300"}`}>
                    {c.emoji} {catName(c)}
                  </button>
                ))}
              </div>
              <p className={`mt-1.5 text-xs ${f.category === "vegetables" || f.category === "food" ? "font-medium text-emerald-800" : "text-muted"}`} data-testid="cat-hint">
                {f.category === "vegetables" || f.category === "food" ? w.dlCatOn : w.dlCatHint}
              </p>
              {lari?.cat && suggested && suggested !== f.category && (
                <button type="button" onClick={() => setF((v) => ({ ...v, category: suggested }))} className="mt-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-900 ring-1 ring-emerald-300" data-testid="cat-suggest">
                  {categoryById(suggested)?.emoji} {fill(w.dlCatSuggest, { c: catName(categoryById(suggested)) })}
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="block text-sm font-medium">
                {w.dlOld}
                <input className={`${inputClass} mt-1`} inputMode="decimal" value={f.oldPrice} onChange={set("oldPrice")} placeholder={workedOut("oldPrice") || "1000"} />
              </label>
              <label className="block text-sm font-medium">
                {w.dlNew}
                <input className={`${inputClass} mt-1`} inputMode="decimal" value={f.newPrice} onChange={set("newPrice")} placeholder={workedOut("newPrice") || "700"} />
              </label>
              <label className="block text-sm font-medium">
                {w.dlPct}
                <input className={`${inputClass} mt-1`} inputMode="numeric" value={f.percent} onChange={set("percent")} placeholder={workedOut("percent") || "30"} />
              </label>
            </div>
            {calcOk && (calcOk.newPrice != null || calcOk.percent != null) && (
              <div className="space-y-1 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm ring-1 ring-emerald-200" data-testid="price-preview" aria-live="polite">
                <p className="text-xs font-semibold text-emerald-900">{w.dlSeeAs}</p>
                <p>
                  {calcOk.newPrice != null && <b className="text-lg">{inr(calcOk.newPrice)}</b>} {calcOk.oldPrice != null && <s className="text-muted">{inr(calcOk.oldPrice)}</s>} {calcOk.percent != null && <span className="font-semibold text-emerald-700">{fill(w.dlOff, { n: calcOk.percent })}</span>}
                </p>
                {(workedOut("percent") || workedOut("newPrice")) && <p className="text-xs text-emerald-900">{fill(w.dlCalcNote, { what: workedOut("percent") ? w.dlWhatPct : w.dlWhatNew })}</p>}
              </div>
            )}
            {calcBad && <p role="alert" className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">{calcBad}</p>}
            <p className="text-xs text-muted">{w.dlPriceHint}</p>
            <label className="block text-sm font-medium">
              {w.dlUntil}
              <input type="date" className={`${inputClass} mt-1`} value={f.endsOn} min={minEnds} max={maxEnds} onChange={set("endsOn")} required />
            </label>
            <p className="text-xs text-muted">
              {fill(w.dlMaxDays, { n: maxDays })}
              {price > 0 && <> {fill(w.dlCostRate, { p: rupees(Math.round(price * 100)) })}</>}
            </p>
            {planOk && (
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900" data-testid="cost-preview">
                {fill(w.dlCostPreview, { d: planDays, p: rupees(Math.round(price * 100)), a: rupees(Math.round(price * 100) * planDays) })}
              </p>
            )}
            <button disabled={saving || uploading} className="w-full rounded-2xl bg-ink py-3.5 text-base font-bold text-white disabled:opacity-60">
              {saving ? w.dlAdding : w.dlAddBtn}
            </button>
          </form>
        )}
        <Msg m={msg} />
      </section>

    </>
  );
  const liveView = paged ? pageSlice(deals, pages.live, pageSize) : { items: deals };
  const endedView = paged ? pageSlice(ended, pages.ended, pageSize) : { items: ended };
  const sizesShown = paged && Math.max(deals.length, ended.length) > PAGE_SIZES[0]; // with 3 or fewer there is nothing to choose
  const listBlock = (
    <>
      <section className="space-y-3">
        <div ref={liveTop} className="flex scroll-mt-20 flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">
            {w.dlYours}
            {paged && deals.length > 0 && <span className="tabular-nums"> ({deals.length})</span>}
          </h2>
          {sizesShown && <PageSizes w={w} size={pageSize} onSize={pickSize} />}
        </div>
        {(price > 0 || bill.paise > 0) && (
          <p className="rounded-xl bg-stone-100 px-3 py-2 text-sm" data-testid="bill-so-far">
            {fill(w.dlBillSoFar, { a: rupees(bill.paise), days: bill.days })}
          </p>
        )}
        {deals.length > 0 && (
          <div className="rounded-2xl bg-white px-4 py-3 ring-1 ring-stone-200" data-testid="reaction-total">
            <p className="text-xs font-semibold text-stone-600">{w.dlStatTitle}</p>
            <Stats s={sumStats(deals)} w={w} big />
            <p className="mt-1 text-xs text-muted">{w.dlStatHint}</p>
          </div>
        )}
        <Msg m={upMsg} />
        {keepable.length >= 2 && (
          <button type="button" onClick={keepAll} disabled={keeping} className="w-full rounded-2xl bg-ink px-4 py-3 text-base font-bold text-white disabled:opacity-60" data-testid="keep-all">
            {keeping ? w.dlKeepAllBusy : fill(w.dlKeepAll, { n: keepable.length })}
          </button>
        )}
        {deals.length === 0 ? (
          <p className="rounded-2xl bg-stone-100 px-4 py-6 text-center text-sm text-muted">{w.dlNone}</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2">
            {liveView.items.map((d) => (
              <OwnerProductCard key={d.id} d={d} w={w} endLabel={fill(w.dlUntilDay, { d: END_FMT[lang].format(new Date(d.endsAt)) })} daysLeft={daysLeft(d)} onRemove={() => remove(d)} removing={removing === d.id} removeError={removeErr?.id === d.id ? removeErr.text : null} update={upProps(d)} />
            ))}
          </ul>
        )}
        {paged && <DealsPager w={w} page={liveView.page} pages={liveView.pages} onPage={(n) => turnPage("live", n, liveTop)} label={w.dlYours} />}
        {ended.length > 0 && (
          <div ref={endedTop} className="scroll-mt-20 space-y-3 pt-2" data-testid="ended-section">
            <h2 className="text-lg font-bold">{w.dlEndedTitle}</h2>
            <p className="text-xs text-muted">{full ? w.dlEndedFull : w.dlEndedHint}</p>
            <ul className="grid gap-4 sm:grid-cols-2">
              {endedView.items.map((d) => (
                <OwnerProductCard key={d.id} d={d} w={w} ended endLabel={fill(w.dlEndedOn, { d: END_FMT[lang].format(new Date(d.endsAt)) })} onRemove={() => remove(d)} removing={removing === d.id} removeError={removeErr?.id === d.id ? removeErr.text : null} update={upProps(d)} />
              ))}
            </ul>
            {paged && <DealsPager w={w} page={endedView.page} pages={endedView.pages} onPage={(n) => turnPage("ended", n, endedTop)} label={w.dlEndedTitle} />}
          </div>
        )}
      </section>
    </>
  );
  const mainBlocks = (
    <>
      {addBlock}
      {listBlock}
    </>
  );
  // A vendor who already has products opens the page to change a price or keep them for tomorrow, not to add: the products come
  // first and the "Add a product" form (about a screen and a half tall) follows. A vendor with no products yet sees the form first.
  const hasProducts = deals.length > 0 || ended.length > 0;
  // The new look (lari wala only, Admin → Deals): the same products, answers and actions, drawn by another component.
  if (look)
    return (
      <LkLari
        {...{ w, lang, who, limit, numbers, fee, boost, holdTill, price, bill, maxDays, minEnds, maxEnds, canUploadPhoto, categories, slotsOn, slots, bank, showBank, slotsFull, lari, supportPhone, shopName, slug }}
        {...{ deals, ended, liveView, endedView, sizesShown, pageSize, pickSize, turnPage, liveTop, endedTop, shownCount, full, keepable, keeping, keepAll, removing, removeErr, remove, upProps, daysLeft, upMsg, seenByCustomers, keepForBoost }}
        {...{ f, set, setF, photo, setPhoto, discardPhoto, uploading, saving, msg, setMsg, photoMsg, pickPhoto, add, setShowBank, suggested, calcOk, calcBad, workedOut, planOk, planDays, catName }}
        {...{ loc, editingLoc, setEditingLoc, locDraft, setLocDraft, locMsg, setLocMsg, locating, rough, locDenied, savingLoc, useMyLocation, saveLocation }}
        {...{ speak, hereCard, needFront, front, frontBusy, frontMsg, pickFront, guideOn, landmark, setLandmark, savedLandmark, savingLm, lmMsg, saveLandmark, entrance, entBusy, entMsg, pickEntrance, removeEntrance }}
        {...{ phone, setPhone, savedPhone, savingPhone, phoneMsg, savePhone, hours, setHours, savedHours, savingHours, hoursMsg, saveHours }}
      />
    );
  return (
    <div className="space-y-5">
      {holdTill && <p className="rounded-2xl bg-sky-50 px-4 py-3 text-sm font-medium text-sky-950 ring-1 ring-sky-200" data-testid="boost-hold">🔒 {fill(w.bstCovHold, { d: END_FMT[lang].format(new Date(`${holdTill}T12:00:00+05:30`)) })}</p>}
      {boost && <BoostCover w={w} lang={lang} boost={boost} products={seenByCustomers} today={minEnds} maxDays={maxDays} price={price} onKeep={keepForBoost} />}
      {hereCard}
      {(!productsFirst || !lari) && numbers && <NumbersCard n={numbers} w={w} />}
      {fee && (
        <section className={`space-y-1 rounded-2xl p-4 ring-1 ${FEE_TONE[fee.state] || FEE_TONE.ok}`} data-testid="fee-card" aria-label={w.dlFeeTitle}>
          <p className="text-xs font-semibold tracking-wide uppercase opacity-80">{w.dlFeeTitle}</p>
          <p className="text-3xl font-extrabold tabular-nums">
            {fmtRs(Math.round(fee.amount * 100))} <span className="text-base font-semibold opacity-80">{w.dlFeePer}</span>
          </p>
          {fee.due && (
            <p className="text-sm font-medium" data-testid="fee-due">
              {fill(w.dlFeeDue, { d: DUE_FMT[lang].format(new Date(`${fee.due}T00:00:00Z`)) })}
              {fee.state === "today" && <> · <b>{w.dlFeeToday}</b></>}
              {fee.state === "soon" && <> · <b>{fill(fee.days === 1 ? w.dlFeeSoon1 : w.dlFeeSoon, { n: fee.days })}</b></>}
            </p>
          )}
          {fee.state === "late" && (
            <p role="alert" className="text-sm font-bold" data-testid="fee-late">
              {fill(fee.days === -1 ? w.dlFeeLate1 : w.dlFeeLate, { n: -fee.days })}
            </p>
          )}
        </section>
      )}
      {productsFirst ? (
        <>
          {hasProducts ? <>{listBlock}{addBlock}</> : mainBlocks}
          <details className="rounded-2xl bg-white ring-1 ring-stone-200" data-testid="setup-fold">
            <summary className="cursor-pointer list-none px-4 py-3.5 text-base font-bold">⚙️ {w.dlSetupTitle}</summary>
            <div className="space-y-5 px-3 pb-4">
              {lari && numbers && <NumbersCard n={numbers} w={w} />}
              {setupBlocks}
            </div>
          </details>
        </>
      ) : (
        <>
          {setupBlocks}
          {mainBlocks}
        </>
      )}
    </div>
  );
}
