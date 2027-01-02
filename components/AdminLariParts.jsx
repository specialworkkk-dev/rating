"use client";

import { useState } from "react";
import VendorMessage from "@/components/VendorMessage";
import { btnSecondary, smallInputClass } from "@/components/ui";
import { cryptoRandomInt, generatePassword } from "@/lib/dealsPasswordGen";
import { addMonthToKey } from "@/lib/dealsBillingCore";

/** One number the admin sets for a shop (limit, days, or price) with its own Save button. Blank = use the shared rule (days and price only). */
export function FieldCell({ row, field, value, placeholder = "", min, max, step, label, onSaved }) {
  const saved = value == null ? "" : String(value);
  const [v, setV] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const changed = v !== saved;
  async function save() {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/deals/shops/${row.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [field]: v }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setV(json[field] == null ? "" : String(json[field]));
      onSaved(json[field] ?? null);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <div className="flex items-center gap-1">
        <input type="number" min={min} max={max} step={step} value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} className={`${smallInputClass} !w-20`} aria-label={`${label} for ${row.name}`} />
        {changed && (
          <button type="button" onClick={save} disabled={busy} className="rounded-lg bg-ink px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
            {busy ? "…" : "Save"}
          </button>
        )}
      </div>
      {err && <p role="alert" className="mt-1 max-w-[12rem] text-xs text-red-700">{err}</p>}
    </div>
  );
}

const fmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** The "products only" password link for a shop that has no owner login (for example one that isn't on Google). */
export function AccessPanel({ row, onChange }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [copied, setCopied] = useState(false);
  const [sentPw, setSentPw] = useState(null); // the password just saved (kept only in this open page, so the message can include it)
  const link = `${typeof window === "undefined" ? "" : window.location.origin}/deals/${row.slug}`;
  const a = row.access;

  async function send(body, okText) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/deals/shops/${row.id}/access`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      onChange(json.access, json.limit);
      if (body.password) setSentPw(body.password);
      setPw("");
      setMsg({ ok: true, text: json.limit ? `${okText} The product limit was 0, so it is now ${json.limit}: change it in the table if you want a different number.` : okText });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function sendQrPage(on, field = "on") {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/deals/shops/${row.id}/qr-page`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ [field]: on }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      onChange({ ...a, qrPage: json.qrPage, showCount: json.showCount, showMessages: json.showMessages, shopPoster: json.shopPoster, newScreen: json.newScreen });
      const texts = {
        count: json.showCount ? "The owner now sees the rating count and stats." : "The owner no longer sees the rating count and stats.",
        messages: json.showMessages ? "The owner now sees the messages customers wrote." : "The owner no longer sees customer messages.",
        poster: json.shopPoster ? "The owner now has the “Shop poster” tab: a loud Special offer poster with a QR that opens the shop in Nearby Deals." : "The owner no longer has the Shop poster tab.",
        on: json.qrPage ? "Rating QR poster switched on for this owner." : "Rating QR poster switched off for this owner.",
        newScreen: json.newScreen ? "This vendor now sees the new screen (products first, Keep all for tomorrow, default category, location help)." : "This vendor is back on the usual screen.",
      };
      setMsg({ ok: true, text: texts[field] });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  return (
    <div className="space-y-3 text-sm">
      <p>
        <b>Products-only link</b>: {a.on ? <span className="font-semibold text-emerald-700">ON</span> : <span className="font-semibold text-stone-500">OFF</span>}
        {a.setAt ? <span className="text-muted"> · password set {fmt.format(new Date(a.setAt))}</span> : null}
        {a.on ? <span className="text-muted" data-testid="lari-app"> · {a.appAt ? `📲 app on their phone, last opened ${fmt.format(new Date(a.appAt))}` : "app not on their phone yet (they are asked on every visit)"}</span> : null}
      </p>
      {(row.off === "trial_ended" || row.off === "payment_due") && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
          This shop’s {row.off === "trial_ended" ? "free trial" : "paid period"} has ended, so the owner can’t add products and customers don’t see the ones already listed. Extend the plan on the shop’s page.
        </p>
      )}
      {a.on && !(row.limit > 0) && (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
          The product limit is 0, so the owner can sign in but can’t add any product. Set the Product limit in the table (for example 5) and save it.
        </p>
      )}
      <p className="text-muted">For a shop with no owner login, for example one that isn’t on Google. The owner opens the link, types this password, and sees only the page for adding discounted products. Nothing else.</p>
      <div className="flex flex-wrap items-center gap-2">
        <input readOnly value={link} className={`${smallInputClass} min-w-[12rem] flex-1`} aria-label="Link to give the owner" onFocus={(e) => e.target.select()} />
        <button type="button" onClick={copy} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>{copied ? "Copied" : "Copy link"}</button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input value={pw} onChange={(e) => setPw(e.target.value)} placeholder={a.hasPassword ? "New password (at least 6)" : "Choose a password (at least 6)"} maxLength={72} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} className={`${smallInputClass} min-w-[12rem] flex-1`} aria-label="Password for this shop’s link" />
        <button type="button" disabled={busy} onClick={() => setPw(generatePassword(cryptoRandomInt()))} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`} data-testid="suggest-password">Suggest one</button>
        <button type="button" disabled={busy || pw.length < 6} onClick={() => send({ password: pw }, a.on ? "New password saved. Anyone signed in before has been signed out." : "Password saved and the link is ON. Give the owner the link and this password.")} className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">
          {a.on ? "Change password" : "Save password & switch on"}
        </button>
        {a.on && (
          <button type="button" disabled={busy} onClick={() => send({ on: false }, "Switched off. The link no longer works.")} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>Switch off</button>
        )}
        {!a.on && a.hasPassword && (
          <button type="button" disabled={busy} onClick={() => send({ on: true }, "Switched on with the password set before.")} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>Switch on again</button>
        )}
      </div>
      <p className="text-xs text-muted">You choose the password (or tap “Suggest one”) and send it to the owner. It is stored scrambled and can’t be shown again.</p>
      {sentPw && <VendorMessage shopName={row.name} link={link} password={sentPw} help={row.helpForMessage || ""} phone={row.publicPhone || row.contactPhone || ""} />}
      <ExtraSwitch
        title="New lari screen for this vendor (try it here first)"
        text="Products first with the setup cards folded below, a “Keep all for tomorrow” button, the default category below pre-selected, and step-by-step help if the phone refuses its location. To turn these on for every vendor, use “New options” at the top of Admin → Deals."
        on={a.newScreen}
        busy={busy || !a.on}
        hint={a.on ? "" : "Switch the products-only link on first"}
        testid="new-screen-switch"
        onToggle={() => sendQrPage(!a.newScreen, "newScreen")}
      />
      {/* The four extras are rarely needed for a hand cart: folded away (open when one of them is on). */}
      <details open={Boolean(a.qrPage || a.showCount || a.showMessages || a.shopPoster)} className="rounded-xl border border-stone-200 p-3" data-testid="lari-extras">
        <summary className="cursor-pointer text-sm font-semibold">Extras for this vendor (rating QR poster, rating count, customer messages, shop poster)</summary>
        <div className="mt-3 space-y-3">
      <div className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 bg-white p-3">
        <div className="min-w-0">
          <p className="font-semibold">Rating QR poster for this owner</p>
          <p className="mt-0.5 text-xs text-muted">
            {a.qrPage
              ? "ON: the owner’s second page has the shop’s rating QR poster, to view, download and print."
              : "OFF: no poster. Switch on to let the owner view, download and print the rating QR poster. The count and messages below are separate switches."}
          </p>
          {a.qrPage && !row.qrSigned && (
            <p className="mt-1 text-xs font-semibold text-amber-800">
              The signed QR is off for this shop, so the poster has the plain link and its ratings won’t count toward the RBT burn.{" "}
              <a href={`/app/admin/shops/${row.id}?tab=qr`} className="underline">Switch it on in the shop’s Rating QR tab</a>.
            </p>
          )}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={Boolean(a.qrPage)}
          aria-label="Rating QR poster for this owner"
          data-testid="qr-page-switch"
          disabled={busy || !a.on}
          title={a.on ? "" : "Switch the products-only link on first"}
          onClick={() => sendQrPage(!a.qrPage)}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${a.qrPage ? "bg-emerald-600" : "bg-stone-300"}`}
        >
          <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${a.qrPage ? "translate-x-6" : "translate-x-1"}`} />
        </button>
      </div>
      <ExtraSwitch
        title="Rating count and stats"
        text="The owner sees how many ratings came in (today, this month, all time), the average and how many 5, 4, 3, 2 and 1 star ones. Numbers only, no graph."
        on={a.showCount}
        busy={busy || !a.on}
        hint={a.on ? "" : "Switch the products-only link on first"}
        testid="show-count-switch"
        onToggle={() => sendQrPage(!a.showCount, "count")}
      />
      <ExtraSwitch
        title="Messages from customers"
        text="The owner reads the messages customers wrote (customers who give 1 to 3 stars can leave one), newest first, with the name and phone if the customer gave them. Read only."
        on={a.showMessages}
        busy={busy || !a.on}
        hint={a.on ? "" : "Switch the products-only link on first"}
        testid="show-messages-switch"
        onToggle={() => sendQrPage(!a.showMessages, "messages")}
      />
      <ExtraSwitch
        title="Shop poster for customers (Special offer)"
        text="The owner gets a “Shop poster” tab: an eye-catching red and gold poster with a QR that opens this shop in the Nearby Deals app. To print (A4, A5) or send (square, tall). Customers scan it at the cart or shop."
        on={a.shopPoster}
        busy={busy || !a.on}
        hint={a.on ? "" : "Switch the products-only link on first"}
        testid="shop-poster-switch"
        onToggle={() => sendQrPage(!a.shopPoster, "poster")}
      />
        </div>
      </details>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </div>
  );
}

/** The admin sets where a shop is, for an owner who can't do it from their phone. */
export function LocationPanel({ row, onSaved }) {
  const [place, setPlace] = useState("");
  const [area, setArea] = useState(row.loc?.area || "");
  const [address, setAddress] = useState(row.loc?.address || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const body = place.trim() ? { place, area, address } : { lat: row.loc?.lat, lng: row.loc?.lng, area, address };
      const res = await fetch(`/api/admin/deals/shops/${row.id}/location`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      onSaved(json.location);
      setPlace("");
      setMsg({ ok: true, text: "Location saved. The shop now shows on the map in the customer app." });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 text-sm">
      <p>
        <b>Shop location</b>:{" "}
        {row.loc ? (
          <span>
            📍 {row.loc.area} <span className="text-muted">({row.loc.lat}, {row.loc.lng})</span>{" "}
            <a href={`https://www.google.com/maps?q=${row.loc.lat},${row.loc.lng}`} target="_blank" rel="noreferrer" className="underline">check on map</a>
          </span>
        ) : (
          <span className="font-semibold text-amber-800">not set yet</span>
        )}
      </p>
      <p className="text-xs text-muted">For an owner who can’t share the location from the phone. In Google Maps open the shop, long-press or search it, copy the link from the address bar (the long one) or the numbers (like 23.0300, 72.5200), and paste it here. Leave the box empty to change only the area name.</p>
      <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="Google Maps link, or 23.0300, 72.5200" maxLength={600} aria-label="Google Maps link or coordinates" data-testid="loc-place" className={`${smallInputClass} w-full`} />
      <div className="grid gap-2 sm:grid-cols-2">
        <input value={area} onChange={(e) => setArea(e.target.value)} placeholder="Area and city, e.g. Satellite, Ahmedabad" maxLength={60} aria-label="Area and city" data-testid="loc-area" className={smallInputClass} />
        <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address (optional)" maxLength={160} aria-label="Address" className={smallInputClass} />
      </div>
      <button type="submit" disabled={busy || (!place.trim() && !row.loc)} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>Save location</button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </form>
  );
}


/** One on/off row for something extra the owner can see on the second page. */
function ExtraSwitch({ title, text, on, busy, hint, testid, onToggle }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 bg-white p-3">
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-xs text-muted">{text}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={Boolean(on)}
        aria-label={title}
        data-testid={testid}
        disabled={busy}
        title={hint}
        onClick={onToggle}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${on ? "bg-emerald-600" : "bg-stone-300"}`}
      >
        <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-6" : "translate-x-1"}`} />
      </button>
    </div>
  );
}

const todayIst = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

/** One fixed advertising price per month for a lari wala shop, and when the next payment is due. The owner sees only these two. */
export function FeePanel({ row, onSaved }) {
  const [fee, setFee] = useState(row.fee == null ? "" : String(row.fee));
  const [due, setDue] = useState(row.due || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const changed = fee !== (row.fee == null ? "" : String(row.fee)) || due !== (row.due || "");
  const late = row.fee != null && row.due && row.due < todayIst();

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/deals/shops/${row.id}/fee`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fee, due, seenFee: row.fee ?? null, seenDue: row.due || null }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setFee(json.fee == null ? "" : String(json.fee));
      setDue(json.due || "");
      onSaved({ fee: json.fee, due: json.due });
      setMsg({ ok: true, text: json.fee == null ? "Removed. This shop is billed per product per day again, for products added or extended from now on. Products already listed keep their price." : "Saved. The owner now sees this price and date in one card." });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 text-sm" data-testid="fee-panel">
      <h2 className="font-semibold">Monthly advertising price (one fixed amount)</h2>
      <p className="text-muted">Type the total you agreed with this shop, for example 3000 a month. The owner sees only this amount and the due date, in one card. No per-product or per-day price. Leave it blank to bill per product per day instead. When the shop pays, press “Mark paid” in Deals → Billing: that moves the date and records the payment. A date changed here is not recorded as a payment.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="block text-xs text-muted">₹ per month</span>
          <input type="number" min="1" max="1000000" step="1" value={fee} onChange={(e) => setFee(e.target.value)} placeholder="e.g. 3000" className={`${smallInputClass} !w-32`} aria-label="Monthly advertising price" />
        </label>
        <label className="space-y-1">
          <span className="block text-xs text-muted">Next payment due</span>
          <input type="date" value={due} onChange={(e) => setDue(e.target.value)} className={`${smallInputClass} !w-40`} aria-label="Next payment due date" />
        </label>
        <button type="button" onClick={() => setDue(addMonthToKey(due && due >= todayIst() ? due : todayIst()))} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`} title="Move the date one month on (from the current date, or from today if it has passed)">
          +1 month
        </button>
        <button disabled={busy || !changed} className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">{busy ? "…" : "Save"}</button>
      </div>
      {late && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">The due date has passed. The owner sees a red “pay now” note. Their products stay on the app. When they pay, press “Mark paid” in Deals → Overdue or Billing, so the payment is recorded.</p>}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </form>
  );
}

/** The help phone number shown on the sign-in box after 5 wrong passwords (so an owner who forgot the password can call and ask for a new one). */
export function HelpPhonePanel({ row, onSaved }) {
  const saved = row.access.helpPhone || "";
  const [phone, setPhone] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/deals/shops/${row.id}/help-phone`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setPhone(json.phone);
      onSaved(json.phone);
      setMsg({ ok: true, text: json.phone ? "Saved. The owner sees this number after 5 wrong passwords." : "Removed. After 5 wrong passwords the owner is only told to contact the account manager." });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 text-sm" data-testid="help-phone-panel">
      <h2 className="font-semibold">Help phone number (if the owner forgets the password)</h2>
      <p className="text-muted">Any number you choose for this shop, for example yours or your team’s. After the owner types a wrong password 5 times, the sign-in box waits 30 seconds and shows this number with a Call button, so they can ask you for a new password. It disappears again once they sign in.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="block text-xs text-muted">Phone number</span>
          <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} placeholder="e.g. 98765 43210" className={`${smallInputClass} !w-48`} aria-label="Help phone number" />
        </label>
        <button disabled={busy || phone.trim() === saved} className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">{busy ? "…" : "Save"}</button>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </form>
  );
}

/** The shop's own phone number, for the "Call" button in the Nearby Deals app (so the vendor doesn't have to type it). */
export function ShopPhonePanel({ row, onSaved }) {
  const saved = row.publicPhone || "";
  const [phone, setPhone] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/deals/shops/${row.id}/phone`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setPhone(json.phone);
      onSaved(json.phone);
      setMsg({ ok: true, text: json.phone ? "Saved. Customers see a Call button with this number." : "Removed. Customers see no Call button until the shop adds a number." });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 text-sm" data-testid="shop-phone-panel">
      <h2 className="font-semibold">Shop phone (for the Call button)</h2>
      <p className="text-muted">The number customers call from the shop in the Nearby Deals app. The owner can also type it on their own page; whichever is saved last is used. Hindi and Gujarati digits are fine.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="block text-xs text-muted">Phone number</span>
          <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} placeholder="e.g. 98765 43210" className={`${smallInputClass} !w-48`} aria-label="Shop phone number" />
        </label>
        <button disabled={busy || phone.trim() === saved} className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">{busy ? "…" : "Save"}</button>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </form>
  );
}

/** The category most of this vendor's products belong to: pre-selected when the vendor adds a product (when the new lari screen is on). */
export function CategoryPanel({ row, categories, onSaved }) {
  const [cat, setCat] = useState(row.dealsCat || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/deals/shops/${row.id}/category`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ category: cat }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      onSaved(json.category);
      setMsg({ ok: true, text: json.category ? "Saved. The vendor’s “Add product” form starts with this category (when the new lari screen is on)." : "Removed. The vendor chooses a category each time." });
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-3 text-sm" data-testid="category-panel">
      <h2 className="font-semibold">Usual category of this shop’s products</h2>
      <p className="text-muted">Most hand carts sell one kind of thing (vegetables, shoes, purses). Choose it here and it is already selected when the vendor adds a product; they can still change it.</p>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="block text-xs text-muted">Category</span>
          <select value={cat} onChange={(e) => setCat(e.target.value)} className={`${smallInputClass} !w-56`} aria-label="Usual category">
            <option value="">None (the vendor chooses)</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.en}</option>)}
            {cat && !categories.some((c) => c.id === cat) && <option value={cat}>{cat} (its chip is switched off, so the vendor won’t see it)</option>}
          </select>
        </label>
        <button disabled={busy || cat === (row.dealsCat || "")} className="rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">{busy ? "…" : "Save"}</button>
      </div>
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </form>
  );
}
