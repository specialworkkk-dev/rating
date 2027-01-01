"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import VendorMessage from "@/components/VendorMessage";
import { btnPrimary, btnSecondary, card, inputClass } from "@/components/ui";
import { addMonthToKey } from "@/lib/dealsBillingCore";
import { istToday } from "@/lib/dealsCore";
import { cryptoRandomInt, generatePassword } from "@/lib/dealsPasswordGen";
import { findPlace } from "@/lib/placeCore";
import { slugify } from "@/lib/shopInput";

const blank = () => ({ name: "", phone: "", slug: "", area: "", place: "", limit: "5", fee: "", due: "", password: "", helpPhone: "" });

/** The whole "add a lari wala" job on one screen: shop, phone, place, product limit, monthly price, password. */
export default function AdminNewVendor({ supportPhone = "", origin = "" }) {
  const [f, setF] = useState(blank);
  const [slugTouched, setSlugTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [done, setDone] = useState(null); // { id, slug, name, password, phone, help }
  const [geo, setGeo] = useState(null); // { finding } | { error } | { lat, lng, accuracy }
  const asked = useRef(0); // a slow answer is dropped if the box was typed in (or the form cleared) meanwhile

  const set = (k) => (e) => {
    const v = e.target.value;
    setF((x) => ({ ...x, [k]: v, ...(k === "name" && !slugTouched ? { slug: slugify(v) } : {}) }));
  };
  const stopLooking = useRef(null);
  const forgetGeo = () => {
    stopLooking.current?.();
    asked.current += 1;
    setGeo(null);
  };
  /** Optional: stand at the cart and fill the place box with this device's position, instead of pasting a link. */
  function useHere() {
    if (!navigator.geolocation) return setGeo({ error: "This browser can’t share its location. Paste the Google Maps link instead." });
    forgetGeo();
    const mine = asked.current;
    setGeo({ finding: true });
    // Always fresh readings (the last one may be the previous cart), taken for some seconds: the best one is used.
    stopLooking.current = findPlace(navigator.geolocation, {
      goodM: 8,
      waitMs: 12_000,
      onDone: (r) => {
        if (mine !== asked.current) return;
        const lat = Math.round(r.lat * 1e5) / 1e5;
        const lng = Math.round(r.lng * 1e5) / 1e5;
        setF((x) => ({ ...x, place: `${lat}, ${lng}` }));
        setGeo({ lat, lng, accuracy: Math.ceil(r.acc ?? 0) });
      },
      onFail: (code) => {
        if (mine !== asked.current) return;
        setGeo({ error: code === 1 ? "Location is blocked for this site. Allow it in the browser settings and press again, or paste the Google Maps link." : "Couldn’t find your location. Switch on GPS and press again, or paste the Google Maps link." });
      },
    });
  }
  useEffect(() => () => stopLooking.current?.(), []); // leaving the page: the GPS goes off
  const link = (slug) => `${origin || (typeof window === "undefined" ? "" : window.location.origin)}/deals/${slug}`;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/admin/deals/vendors", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, due: f.fee.trim() ? f.due : "" }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t create the vendor");
      setDone({ id: json.id, slug: json.slug, name: f.name.trim(), password: f.password.trim(), phone: json.phone || "", help: json.helpPhone || supportPhone });
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="space-y-4" data-testid="vendor-created">
        <section className={`${card} space-y-3`}>
          <h2 className="text-lg font-bold">✓ {done.name} is ready</h2>
          <p className="text-sm text-muted">The shop is active with no end date, the link is ON, and its location, product limit and monthly price are saved. Send the vendor the message below.</p>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <code className="min-w-0 rounded-lg bg-stone-100 px-3 py-2 break-all">{link(done.slug)}</code>
          </div>
          <VendorMessage shopName={done.name} link={link(done.slug)} password={done.password} help={done.help} phone={done.phone} />
          <div className="flex flex-wrap gap-2">
            <Link href={`/app/admin/shops/${done.id}?tab=lari`} className={btnPrimary}>Open this vendor</Link>
            <button type="button" className={btnSecondary} onClick={() => { setDone(null); setF(blank()); setSlugTouched(false); forgetGeo(); }}>Add another vendor</button>
          </div>
        </section>
      </div>
    );
  }

  const dueDefault = addMonthToKey(istToday());
  return (
    <form onSubmit={submit} className={`${card} space-y-4`} data-testid="new-vendor-form">
      <p className="text-sm text-muted">For a hand cart or small shop that only adds discounted products. It is not a rating shop: no Google Place ID, no free trial that ends. The shop stays on the app until you switch it off.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">Shop name
          <input className={`${inputClass} mt-1`} value={f.name} onChange={set("name")} maxLength={80} required data-testid="nv-name" />
        </label>
        <label className="block text-sm font-medium">Vendor mobile number
          <input className={`${inputClass} mt-1`} type="tel" inputMode="tel" value={f.phone} onChange={set("phone")} maxLength={20} placeholder="98765 43210" required data-testid="nv-phone" />
          <span className="mt-1 block text-xs font-normal text-muted">Customers see a Call button with this number, and you send the link here.</span>
        </label>
        <label className="block text-sm font-medium">Area and city
          <input className={`${inputClass} mt-1`} value={f.area} onChange={set("area")} maxLength={60} placeholder="Satellite, Ahmedabad" required data-testid="nv-area" />
        </label>
        <label className="block text-sm font-medium">Link name
          <input className={`${inputClass} mt-1`} value={f.slug} onChange={(e) => { setSlugTouched(true); setF((x) => ({ ...x, slug: e.target.value.toLowerCase() })); }} maxLength={60} placeholder="made from the name" data-testid="nv-slug" />
          <span className="mt-1 block break-all text-xs font-normal text-muted">{link(f.slug || "…")}</span>
        </label>
      </div>
      <div className="space-y-2">
        <label className="block text-sm font-medium">Where the cart or shop stands: a Google Maps link, or “lat, lng”
          <input className={`${inputClass} mt-1`} value={f.place} onChange={(e) => { forgetGeo(); set("place")(e); }} maxLength={600} placeholder="https://www.google.com/maps/…@23.03,72.52,17z   or   23.0300, 72.5200" required data-testid="nv-place" />
          <span className="mt-1 block text-xs font-normal text-muted">Use the long Google Maps link (not the short maps.app.goo.gl one). Many shops in one building? Add them all, then use “Same building” to give them one pin.</span>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={`${btnSecondary} !py-2 !text-sm`} onClick={useHere} disabled={geo?.finding} data-testid="nv-here">{geo?.finding ? "Finding your location…" : "📍 Use my current location"}</button>
          <span className="text-xs text-muted">Optional. Press it only when you are standing at the cart or shop.</span>
        </div>
        {geo?.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800" data-testid="nv-geo-error">{geo.error}</p>}
        {geo?.lat != null && (
          <p role="status" className={`rounded-lg px-3 py-2 text-xs ${geo.accuracy > 100 ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`} data-testid="nv-geo-ok">
            Location filled in, accurate to about {geo.accuracy} m.{geo.accuracy > 100 ? " That is rough: press again in the open, or paste the Google Maps link." : ""}{" "}
            <a href={`https://www.google.com/maps?q=${geo.lat},${geo.lng}`} target="_blank" rel="noreferrer" className="font-semibold underline">Check on map</a>
          </p>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block text-sm font-medium">Products allowed
          <input className={`${inputClass} mt-1`} inputMode="numeric" value={f.limit} onChange={set("limit")} data-testid="nv-limit" />
        </label>
        <label className="block text-sm font-medium">Monthly price ₹ <span className="font-normal text-muted">(optional)</span>
          <input className={`${inputClass} mt-1`} inputMode="decimal" value={f.fee} onChange={(e) => { const v = e.target.value; setF((x) => ({ ...x, fee: v, due: x.due || (v.trim() ? dueDefault : "") })); }} placeholder="1500" data-testid="nv-fee" />
        </label>
        <label className="block text-sm font-medium">First due date
          <input type="date" className={`${inputClass} mt-1`} value={f.due} onChange={set("due")} disabled={!f.fee.trim()} data-testid="nv-due" />
        </label>
      </div>
      <div className="space-y-1">
        <label className="block text-sm font-medium" htmlFor="nv-password">Password for the vendor</label>
        <div className="flex flex-wrap items-center gap-2">
          <input id="nv-password" className={`${inputClass} !w-48`} value={f.password} onChange={set("password")} maxLength={72} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="at least 6" required data-testid="nv-password" />
          <button type="button" className={`${btnSecondary} !py-2 !text-sm`} onClick={() => setF((x) => ({ ...x, password: generatePassword(cryptoRandomInt()) }))} data-testid="nv-suggest">Suggest one</button>
        </div>
        <p className="text-xs text-muted">Six easy digits are best for a vendor on a basic phone. It is stored scrambled and can’t be shown again; the message on the next screen has it.</p>
      </div>
      <label className="block text-sm font-medium">Help phone <span className="font-normal text-muted">(optional)</span>
        <input className={`${inputClass} mt-1 !w-56`} type="tel" inputMode="tel" value={f.helpPhone} onChange={set("helpPhone")} maxLength={20} placeholder={supportPhone || "98765 43210"} data-testid="nv-help" />
        <span className="mt-1 block text-xs font-normal text-muted">Shown after 5 wrong passwords. {supportPhone ? `Left blank, the vendor is shown your support number (${supportPhone}).` : "Left blank, the vendor sees no number: set your support number in Admin → Shops."}</span>
      </label>
      {err && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800" data-testid="nv-error">{err}</p>}
      <button disabled={busy || Boolean(geo?.finding)} className={btnPrimary} data-testid="nv-submit">{busy ? "Creating…" : "Create vendor"}</button>
    </form>
  );
}
