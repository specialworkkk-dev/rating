"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { btnPrimary, btnSecondary, card, smallInputClass } from "@/components/ui";
import AdPicture from "@/components/AdPicture";
import ShopPicker from "@/components/ShopPicker";
import { AD_MAX_SHOWN, adStatus, ctr } from "@/lib/adsCore";
import { fmtRs } from "@/lib/dealsBillingCore";
import { istToday } from "@/lib/dealsCore";
import { withPhotoImage } from "@/lib/readPhoto";

const SLOTS = [
  { key: "image", label: "English", note: "Required. Also used for any language without its own picture." },
  { key: "imageHi", label: "Hindi (हिंदी)", note: "Optional" },
  { key: "imageGu", label: "Gujarati (ગુજરાતી)", note: "Optional" },
];
const KINDS = [
  { id: "shop", label: "A shop in the app", ph: "sharma-sweets", hint: "The last part of the shop’s link: nearby-deals/shop/this-part" },
  { id: "call", label: "A phone call", ph: "98765 43210", hint: "The customer’s phone dials this number." },
  { id: "whatsapp", label: "WhatsApp chat", ph: "98765 43210", hint: "Opens a WhatsApp chat with this number." },
  { id: "link", label: "A website", ph: "https://example.com/offer", hint: "Must start with https://. Opens in a new tab." },
];
const BADGE = {
  live: ["Live", "bg-emerald-100 text-emerald-800"],
  scheduled: ["Scheduled", "bg-sky-100 text-sky-800"],
  ended: ["Ended", "bg-stone-200 text-stone-700"],
  paused: ["Paused", "bg-amber-100 text-amber-800"],
};
const label = "block text-sm font-medium text-stone-700";
const dayName = (k) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${k}T00:00:00Z`));
const addDays = (k, n) => new Date(Date.parse(`${k}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const blank = (today) => ({ id: null, title: "", advertiser: "", image: "", imageHi: "", imageGu: "", kind: "shop", value: "", text: "", startsOn: today, endsOn: addDays(today, 29), areaOn: false, lat: "", lng: "", km: "5", price: "", paid: false });
const toForm = (a) => ({
  id: a.id, title: a.title, advertiser: a.advertiser, image: a.image, imageHi: a.imageHi, imageGu: a.imageGu,
  kind: a.target.kind, value: a.target.value, text: a.target.text || "", startsOn: a.startsOn, endsOn: a.endsOn,
  areaOn: Boolean(a.area), lat: a.area ? String(a.area.lat) : "", lng: a.area ? String(a.area.lng) : "", km: a.area ? String(a.area.km) : "5",
  price: a.price == null ? "" : String(a.price), paid: a.paid,
});
const toBody = (f, paused) => ({
  title: f.title, advertiser: f.advertiser, image: f.image, imageHi: f.imageHi, imageGu: f.imageGu,
  target: { kind: f.kind, value: f.value, text: f.text }, startsOn: f.startsOn, endsOn: f.endsOn,
  area: f.areaOn ? { lat: f.lat, lng: f.lng, km: f.km } : null, price: f.price, paid: f.paid, paused,
});
/** An edit leaves out what this form didn't change, so it can't switch a campaign back on (or unpaid) behind another admin's back. */
const editBody = (f, from) => ({ ...toBody(f), paused: undefined, ...(f.paid === from.paid ? { paid: undefined } : {}) });

/** A banner picture made small enough for a phone (at most 1600 px wide), as WebP (or JPEG where the phone can't make WebP). */
async function shrink(file, max = 1600) {
  return withPhotoImage(file, (img) => {
    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;
    if (!(w0 > 0 && h0 > 0)) throw new Error("That file couldn’t be read as a picture");
    const scale = Math.min(1, max / w0);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w0 * scale));
    canvas.height = Math.max(1, Math.round(h0 * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("That file couldn’t be read as a picture");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (webp) => (webp && webp.type === "image/webp" ? resolve(webp) : canvas.toBlob((jpg) => (jpg ? resolve(jpg) : reject(new Error("That file couldn’t be read as a picture"))), "image/jpeg", 0.85)),
        "image/webp",
        0.85
      )
    );
  });
}

const CTA_EN = { shop: "View shop", call: "Call now", whatsapp: "Chat now", link: "Learn more" };

/** What the customer sees: the picture at the banner's shape, with the small "Ad" tag and the button. */
function Preview({ src, alt, kind = "link" }) {
  return (
    <div className="relative mx-auto w-full max-w-xl overflow-hidden rounded-3xl shadow-lg ring-1 ring-stone-200">
      {src ? (
        <AdPicture src={src} alt={alt || "Banner preview"} eager />
      ) : (
        <div className="grid aspect-[2/1] w-full place-items-center bg-stone-100 text-xs text-stone-500">No picture yet</div>
      )}
      <span className="pointer-events-none absolute top-3 left-3 rounded-md bg-black/60 px-2 py-1 text-[10px] leading-none font-extrabold tracking-wide text-white uppercase">Ad</span>
      {src && <span className="pointer-events-none absolute right-3 bottom-3 rounded-full bg-white/95 px-3.5 py-1.5 text-xs font-extrabold text-stone-900 shadow-md ring-1 ring-black/5">{CTA_EN[kind] || CTA_EN.link} ›</span>}
    </div>
  );
}

function Editor({ start, uploads, places, onSaved, onCancel }) {
  const [f, setF] = useState(start.form);
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(null); // the slot being uploaded
  const [err, setErr] = useState("");
  const [lang, setLang] = useState("image");
  const [geo, setGeo] = useState("");
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const kind = KINDS.find((k) => k.id === f.kind);

  async function upload(slot, file) {
    if (!file) return;
    setErr("");
    setUp(slot);
    try {
      const blob = await shrink(file);
      const fd = new FormData();
      fd.append("file", new File([blob], `banner.${blob.type === "image/webp" ? "webp" : "jpg"}`, { type: blob.type }));
      const res = await fetch("/api/admin/ads/image", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t upload the picture");
      setF((x) => ({ ...x, [slot]: json.url }));
    } catch (e) {
      setErr(e.message || "Couldn’t upload the picture");
    } finally {
      setUp(null);
    }
  }

  // "23.0225, 72.5714" pasted from Google Maps into the first box fills both.
  const onLat = (e) => {
    const v = e.target.value;
    const m = v.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
    setF((x) => (m ? { ...x, lat: m[1], lng: m[2] } : { ...x, lat: v }));
  };

  function pickPlace(p) {
    setF((x) => ({ ...x, lat: String(p.lat), lng: String(p.lng) }));
    setGeo(`Centre set to ${p.name}${p.area ? ` (${p.area})` : ""}.`);
  }
  function useHere() {
    if (!navigator.geolocation) return setGeo("This browser can’t share its location. Choose a shop instead.");
    setGeo("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setF((x) => ({ ...x, lat: String(Math.round(p.coords.latitude * 1e5) / 1e5), lng: String(Math.round(p.coords.longitude * 1e5) / 1e5) }));
        setGeo("Centre set to where you are now.");
      },
      () => setGeo("Couldn’t get your location (allow it in the browser, or choose a shop instead)."),
      { timeout: 12000, maximumAge: 60_000 }
    );
  }

  async function save(e) {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const res = await fetch(f.id ? `/api/admin/ads/${f.id}` : "/api/admin/ads", { method: f.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f.id ? editBody(f, start.form) : toBody(f, false)) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      const over = f.endsOn < istToday();
      onSaved(f.id ? "Campaign saved." : over ? "Campaign created, but its last day has passed, so it is not shown. Change the dates to run it." : "Campaign created. It shows in the app within a few minutes once its first day arrives.");
    } catch (e2) {
      setErr(e2.message);
      setBusy(false);
    }
  }

  const shown = f[lang] || f.image;
  return (
    <form onSubmit={save} className={`${card} space-y-5`} data-testid="ad-editor" aria-label={f.id ? "Edit campaign" : "New campaign"}>
      <h2 className="text-lg font-bold">{f.id ? "Edit campaign" : "New campaign"}</h2>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>Campaign name <span className="font-normal text-stone-500">(only you see it)</span>
          <input className={`${smallInputClass} mt-1`} value={f.title} onChange={set("title")} maxLength={60} required placeholder="Diwali sale, Sharma Sweets" data-testid="ad-title" />
        </label>
        <label className={label}>Advertiser
          <input className={`${smallInputClass} mt-1`} value={f.advertiser} onChange={set("advertiser")} maxLength={60} required placeholder="Sharma Sweets" data-testid="ad-advertiser" />
          <span className="mt-1 block text-xs font-normal text-stone-500">Read out as the picture’s description to screen-reader users.</span>
        </label>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Banner pictures</legend>
        <p className="text-xs text-stone-500">Best size 1600 × 800 pixels (2 wide to 1 tall, like a big shop-window banner). Keep the words and the offer in the middle, away from the bottom-right corner where the button sits. An older 3 to 1 picture still works: it is shown whole on a soft blurred background. JPG, PNG or WebP. It is shrunk for phones automatically. {!uploads && <b className="text-red-700">Picture uploads aren’t set up yet, so a banner can’t be saved.</b>}</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {SLOTS.map((s) => (
            <div key={s.key} className="space-y-2 rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200">
              <p className="text-sm font-medium">{s.label}</p>
              {f[s.key] ? (
                // eslint-disable-next-line @next/next/no-img-element -- admin preview of an uploaded picture
                <div className="overflow-hidden rounded-lg ring-1 ring-stone-200"><AdPicture src={f[s.key]} /></div>
              ) : (
                <div className="grid aspect-[2/1] w-full place-items-center rounded-lg bg-white text-xs text-stone-500 ring-1 ring-stone-200">{s.note}</div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <label className={`${btnSecondary} cursor-pointer !px-3 !py-1.5 !text-xs ${up || !uploads ? "pointer-events-none opacity-60" : ""}`}>
                  {up === s.key ? "Uploading…" : f[s.key] ? "Replace" : "Choose picture"}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={Boolean(up) || !uploads} onChange={(e) => { upload(s.key, e.target.files?.[0]); e.target.value = ""; }} data-testid={`ad-file-${s.key}`} />
                </label>
                {f[s.key] && s.key !== "image" && <button type="button" onClick={() => setF((x) => ({ ...x, [s.key]: "" }))} className="text-xs font-medium text-red-700 underline">Remove</button>}
              </div>
            </div>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">When a customer taps the banner</legend>
        <div className="grid gap-3 sm:grid-cols-[14rem_1fr]">
          <label className={label}>It goes to
            <select className={`${smallInputClass} mt-1`} value={f.kind} onChange={(e) => setF((x) => ({ ...x, kind: e.target.value, value: "" }))} data-testid="ad-kind">
              {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
            </select>
          </label>
          <label className={label}>{f.kind === "shop" ? "Shop’s address name" : f.kind === "link" ? "Website link" : "Phone number"}
            <input className={`${smallInputClass} mt-1`} value={f.value} onChange={set("value")} maxLength={300} required placeholder={kind.ph} inputMode={f.kind === "call" || f.kind === "whatsapp" ? "tel" : f.kind === "link" ? "url" : "text"} autoCapitalize="off" data-testid="ad-value" />
            <span className="mt-1 block text-xs font-normal text-stone-500">{kind.hint}</span>
          </label>
        </div>
        {f.kind === "whatsapp" && (
          <label className={label}>Message already typed for the customer <span className="font-normal text-stone-500">(optional)</span>
            <input className={`${smallInputClass} mt-1`} value={f.text} onChange={set("text")} maxLength={120} placeholder="Hi, I saw your offer on Nearby Deals" />
          </label>
        )}
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">When it runs <span className="font-normal text-stone-500">(both days included, India time)</span></legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>First day<input type="date" className={`${smallInputClass} mt-1`} value={f.startsOn} onChange={set("startsOn")} required data-testid="ad-start" /></label>
          <label className={label}>Last day<input type="date" className={`${smallInputClass} mt-1`} value={f.endsOn} min={f.startsOn} onChange={set("endsOn")} required data-testid="ad-end" /></label>
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Where <span className="font-normal text-stone-500">(optional)</span></legend>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.areaOn} onChange={set("areaOn")} className="size-4" data-testid="ad-area-on" />Show only to customers who are near one place</label>
        {f.areaOn && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
              <ShopPicker screen="ads" first={places} label="Around which shop?" none="No shop has a saved location yet" onPick={pickPlace} testid="ad-place" />
              <div className="flex items-end"><button type="button" onClick={useHere} className={`${btnSecondary} w-full sm:w-auto`} data-testid="ad-here">📍 Use my location now</button></div>
            </div>
            {geo && <p role="status" className="text-sm text-stone-600">{geo}</p>}
            <div>
              <p className={label}>How far around it?</p>
              <div className="mt-1 flex flex-wrap gap-2" role="group" aria-label="Distance">
                {[2, 5, 10, 20].map((k) => <button key={k} type="button" onClick={() => setF((x) => ({ ...x, km: String(k) }))} aria-pressed={String(f.km) === String(k)} className={`rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ${String(f.km) === String(k) ? "bg-ink text-white ring-ink" : "bg-white text-stone-700 ring-stone-300"}`} data-testid={`ad-km-${k}`}>{k} km</button>)}
              </div>
            </div>
            {f.lat && f.lng ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900" data-testid="ad-area-summary">Shown to customers within <b>{f.km || "?"} km</b> of {f.lat}, {f.lng}.</p> : <p className="text-sm text-amber-800">Choose a shop or use your location to set the centre.</p>}
            <div className="space-y-2">
              <p className="text-sm font-medium text-stone-700">Or type the place yourself <span className="font-normal text-stone-500">(the choices above fill these in; you can also change them)</span></p>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className={label}>Latitude<input className={`${smallInputClass} mt-1`} value={f.lat} onChange={onLat} inputMode="decimal" placeholder="23.0225 (or paste both from Google Maps)" data-testid="ad-lat" /></label>
                <label className={label}>Longitude<input className={`${smallInputClass} mt-1`} value={f.lng} onChange={set("lng")} inputMode="decimal" placeholder="72.5714" data-testid="ad-lng" /></label>
                <label className={label}>Within (km)<input className={`${smallInputClass} mt-1`} value={f.km} onChange={set("km")} inputMode="decimal" placeholder="5" data-testid="ad-km" /></label>
              </div>
            </div>
            <p className="text-xs text-stone-500">A customer who hasn’t shared their position will not see this banner.</p>
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="text-sm font-semibold">Money <span className="font-normal text-stone-500">(for your records, never shown to customers)</span></legend>
        <div className="flex flex-wrap items-end gap-4">
          <label className={label}>Price charged (₹)<input className={`${smallInputClass} mt-1 w-40`} value={f.price} onChange={set("price")} inputMode="decimal" placeholder="5000" data-testid="ad-price" /></label>
          <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={f.paid} onChange={set("paid")} className="size-4" />Paid</label>
        </div>
      </fieldset>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold">Preview</p>
          <div className="flex gap-1 text-xs" role="group" aria-label="Preview language">
            {SLOTS.map((s) => <button key={s.key} type="button" onClick={() => setLang(s.key)} aria-pressed={lang === s.key} className={`rounded-full px-2.5 py-1 font-medium ${lang === s.key ? "bg-ink text-white" : "bg-stone-100 text-stone-700"}`}>{s.label.split(" ")[0]}</button>)}
          </div>
        </div>
        <Preview src={shown} alt={f.advertiser} kind={f.kind} />
      </div>

      {err && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800" data-testid="ad-error">{err}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy || Boolean(up)} className={btnPrimary} data-testid="ad-save">{busy ? "Saving…" : f.id ? "Save changes" : "Create campaign"}</button>
        <button type="button" onClick={onCancel} disabled={busy} className={btnSecondary}>Cancel</button>
      </div>
    </form>
  );
}

function Report({ id }) {
  const [days, setDays] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    let live = true;
    fetch(`/api/admin/ads/${id}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("bad"))))
      .then((j) => live && setDays(j.days))
      .catch(() => live && setErr("Couldn’t load the days"));
    return () => {
      live = false;
    };
  }, [id]);
  if (err) return <p role="alert" className="text-sm text-red-700">{err}</p>;
  if (!days) return <p className="text-sm text-stone-500">Loading…</p>;
  if (!days.length) return <p className="text-sm text-stone-500">No views yet.</p>;
  return (
    <div className="max-h-64 overflow-auto rounded-xl ring-1 ring-stone-200" data-testid="ad-days">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-stone-50 text-xs text-stone-600"><tr><th className="px-3 py-2">Day</th><th className="px-3 py-2 text-right">Views</th><th className="px-3 py-2 text-right">Taps</th><th className="px-3 py-2 text-right">Tap rate</th></tr></thead>
        <tbody>{days.map((d) => <tr key={d.day} className="border-t border-stone-100"><td className="px-3 py-1.5">{dayName(d.day)}</td><td className="px-3 py-1.5 text-right">{d.views}</td><td className="px-3 py-1.5 text-right">{d.clicks}</td><td className="px-3 py-1.5 text-right">{ctr(d.views, d.clicks)}%</td></tr>)}</tbody>
      </table>
    </div>
  );
}

/** The admin's Ads page: the master switch, every campaign with its figures, and the editor. */
export default function AdminAds({ initial, initialOn, today, uploads, places }) {
  const router = useRouter();
  const [ads, setAds] = useState(initial);
  const [on, setOn] = useState(initialOn);
  const [edit, setEdit] = useState(null); // { form, paused } | null
  const [open, setOpen] = useState(null); // campaign whose days are shown
  const [ask, setAsk] = useState(null); // campaign being deleted
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);

  async function reload() {
    const res = await fetch("/api/admin/ads", { cache: "no-store" });
    if (res.ok) setAds((await res.json()).ads);
    router.refresh();
  }
  async function call(key, url, method, body, ok) {
    setBusy(key);
    setMsg(null);
    try {
      const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      await reload();
      if (ok) setMsg({ ok: true, text: ok });
      return json;
    } catch (e) {
      setMsg({ ok: false, text: e.message });
      return null;
    } finally {
      setBusy(null);
    }
  }
  const toggleSwitch = async () => {
    const next = !on;
    const bought = ads.filter((a) => a.boost && !a.paused && a.endsOn >= today).length; // shops paid for these
    if (!next && bought && !window.confirm(`${bought} paid shop banner${bought === 1 ? " is" : "s are"} running or waiting to start. Switching off hides ${bought === 1 ? "it" : "them"} too, and the paid days keep counting. Switch all banners off?`)) return;
    const r = await call("switch", "/api/admin/ads/switch", "PUT", { on: next }, next ? "Banners are on." : "All banners are off. Customers see none.");
    if (r) setOn(next);
  };

  const rows = [...ads].sort((a, b) => a.order - b.order);
  const live = rows.filter((a) => adStatus(a, today) === "live");
  const firstOrder = rows.length ? rows[0].order : 0;
  const tot = ads.reduce((s, a) => ({ v: s.v + a.views, c: s.c + a.clicks }), { v: 0, c: 0 });

  if (edit) {
    return <Editor start={edit} uploads={uploads} places={places} onCancel={() => setEdit(null)} onSaved={async (text) => { setEdit(null); await reload(); setMsg({ ok: true, text }); }} />;
  }

  return (
    <div className="space-y-4">
      <section className={`${card} space-y-3`}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="mr-auto">
            <p className="font-semibold">Banners in the Nearby Deals app</p>
            <p className="text-sm text-muted">One banner strip sits under the green top of the home page. Up to {AD_MAX_SHOWN} running campaigns take turns. With no campaign running, nothing is shown.</p>
          </div>
          <button type="button" role="switch" aria-checked={on} onClick={toggleSwitch} disabled={busy === "switch"} className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ring-1 ${on ? "bg-emerald-100 text-emerald-900 ring-emerald-300" : "bg-stone-100 text-stone-700 ring-stone-300"}`} data-testid="ad-master">
            <span className={`size-2.5 rounded-full ${on ? "bg-emerald-600" : "bg-stone-400"}`} aria-hidden="true" />
            {on ? "All banners ON" : "All banners OFF"}
          </button>
        </div>
        {!on && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">Every banner is hidden from customers until you switch this back on.</p>}
        {live.length > AD_MAX_SHOWN && <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">{live.length} campaigns are live but a customer sees only {AD_MAX_SHOWN}. Banners shops paid for through Boost get the places first; yours fill what is left, in the order below.</p>}
      </section>

      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`} data-testid="ad-msg">{msg.text}</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => setEdit({ form: blank(today), paused: false })} className={btnPrimary} data-testid="ad-new">+ New campaign</button>
        {ads.length > 0 && <p className="text-sm text-muted">{ads.length} campaign{ads.length === 1 ? "" : "s"} · {tot.v.toLocaleString("en-IN")} views · {tot.c.toLocaleString("en-IN")} taps · {ctr(tot.v, tot.c)}% tap rate</p>}
      </div>

      {rows.length === 0 ? (
        <p className="rounded-2xl bg-stone-100 px-4 py-8 text-center text-sm text-stone-600" data-testid="ad-empty">No campaigns yet. Make one and it appears on the app’s home page.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((a) => {
            const st = adStatus(a, today);
            const [stText, stCls] = BADGE[st];
            const tgt = KINDS.find((k) => k.id === a.target.kind);
            return (
              <li key={a.id} className={`${card} space-y-3`} data-testid="ad-row" data-status={st}>
                <div className="flex flex-wrap gap-4">
                  <div className="w-full sm:w-56"><Preview src={a.image} alt={a.advertiser} kind={a.target?.kind} /></div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold">{a.title}</h3>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${stCls}`} data-testid="ad-status">{stText}</span>
                      {a.price != null && <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${a.paid ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{fmtRs(Math.round(a.price * 100))} · {a.paid ? "paid" : "not paid"}</span>}
                      {a.price == null && a.paid && <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">paid</span>}
                    </div>
                    <p className="text-sm text-muted">{a.advertiser} · {dayName(a.startsOn)} to {dayName(a.endsOn)}</p>
                    <p className="text-sm text-muted">Goes to: {tgt?.label.toLowerCase()} <span className="break-all text-stone-800">{a.target.value}</span>{a.area ? ` · only within ${a.area.km} km of ${a.area.lat}, ${a.area.lng}` : ""}{a.imageHi || a.imageGu ? ` · own picture in ${[a.imageHi && "Hindi", a.imageGu && "Gujarati"].filter(Boolean).join(" and ")}` : ""}</p>
                    {a.closedShop && <p className="text-sm font-medium text-amber-800">Not shown to customers: this shop has no page now (paused, ended, removed or without Nearby Deals).</p>}
                    <p className="text-sm" data-testid="ad-figures"><b>{a.views.toLocaleString("en-IN")}</b> views · <b>{a.clicks.toLocaleString("en-IN")}</b> taps · <b>{ctr(a.views, a.clicks)}%</b> tap rate</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setEdit({ form: toForm(a), paused: a.paused })} className={`${btnSecondary} !px-3 !py-1.5`}>Edit</button>
                  <button type="button" disabled={busy === a.id} onClick={() => call(a.id, `/api/admin/ads/${a.id}`, "PUT", { paused: !a.paused }, a.paused ? "Campaign resumed." : "Campaign paused.")} className={`${btnSecondary} !px-3 !py-1.5`} data-testid="ad-pause">{a.paused ? "Resume" : "Pause"}</button>
                  <button type="button" disabled={busy === a.id} onClick={() => call(a.id, `/api/admin/ads/${a.id}`, "PUT", { paid: !a.paid }, a.paid ? "Marked not paid." : "Marked paid.")} className={`${btnSecondary} !px-3 !py-1.5`}>{a.paid ? "Mark not paid" : "Mark paid"}</button>
                  {a.order !== firstOrder && <button type="button" disabled={busy === a.id} onClick={() => call(a.id, `/api/admin/ads/${a.id}`, "PUT", { order: firstOrder - 1 }, "Moved to the front.")} className={`${btnSecondary} !px-3 !py-1.5`}>Show first</button>}
                  <button type="button" onClick={() => setOpen(open === a.id ? null : a.id)} aria-expanded={open === a.id} className={`${btnSecondary} !px-3 !py-1.5`}>Days</button>
                  <a href={`/api/admin/ads/${a.id}/csv`} className={`${btnSecondary} !px-3 !py-1.5`}>⬇ CSV</a>
                  {ask === a.id ? (
                    <span className="inline-flex items-center gap-2 rounded-lg bg-red-50 px-3 py-1 text-sm text-red-900">
                      Delete it and its figures?
                      <button type="button" disabled={busy === a.id} onClick={async () => { const r = await call(a.id, `/api/admin/ads/${a.id}`, "DELETE", null, "Campaign deleted."); if (r) setAsk(null); }} className="font-bold underline" data-testid="ad-delete-yes">Yes, delete</button>
                      <button type="button" onClick={() => setAsk(null)} className="underline">No</button>
                    </span>
                  ) : (
                    <button type="button" onClick={() => setAsk(a.id)} className="rounded-lg px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50" data-testid="ad-delete">Delete</button>
                  )}
                </div>
                {open === a.id && <Report id={a.id} />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
