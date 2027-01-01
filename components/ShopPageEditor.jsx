"use client";

import { useEffect, useRef, useState } from "react";
import CopyButton from "./CopyButton";
import PageHead from "./PageHead";
import ShopPhoneCard from "./ShopPhoneCard";
import { btnPrimary, btnSecondary, card, smallInputClass } from "./ui";
import { useBackLayers } from "./useBackLayers";
import { ACCENTS, DAY_NAMES, LIMITS, istNow, newId, parseMenuText } from "@/lib/shopPageCore";

const TABS = [
  ["menu", "🍽️ Menu"],
  ["info", "🕒 Hours & info"],
  ["share", "📲 Share"],
];

function Toggle({ on, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${on ? "bg-emerald-600" : "bg-stone-300"}`}
    >
      <span className={`inline-block size-4.5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5.5" : "translate-x-0.5"}`} />
    </button>
  );
}

const VEG = {
  "": { dot: "bg-stone-200 ring-stone-300", title: "No mark" },
  veg: { dot: "bg-emerald-600 ring-emerald-700", title: "Veg" },
  nonveg: { dot: "bg-red-600 ring-red-700", title: "Non-veg" },
};
const nextVeg = (v) => (v === "" ? "veg" : v === "veg" ? "nonveg" : "");

function ItemRow({ item, today, onChange, onDelete }) {
  const soldOut = item.soldOutOn === today;
  const [more, setMore] = useState(Boolean(item.desc));
  return (
    <div className={`rounded-xl bg-stone-50 p-2.5 ring-1 ring-stone-200 ${soldOut ? "opacity-70" : ""}`}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onChange({ veg: nextVeg(item.veg) })}
          title={`${VEG[item.veg].title} (tap to change)`}
          aria-label={`Mark: ${VEG[item.veg].title}. Tap to change.`}
          className="flex size-7 shrink-0 items-center justify-center rounded-md border border-stone-300 bg-white"
        >
          <span className={`size-3 rounded-full ring-2 ${VEG[item.veg].dot}`} />
        </button>
        <input value={item.name} maxLength={LIMITS.name} onChange={(e) => onChange({ name: e.target.value })} placeholder="Item name" className={`${smallInputClass} min-w-0 flex-1`} aria-label="Item name" />
        <div className="relative w-24 shrink-0">
          <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted">₹</span>
          <input value={item.price} maxLength={LIMITS.price} inputMode="decimal" onChange={(e) => onChange({ price: e.target.value })} placeholder="Price" className={`${smallInputClass} pl-6`} aria-label="Price" />
        </div>
      </div>
      {more && (
        <input value={item.desc} maxLength={LIMITS.desc} onChange={(e) => onChange({ desc: e.target.value })} placeholder="A short line about it (optional)" className={`${smallInputClass} mt-2`} aria-label="Description" />
      )}
      <div className="mt-2 flex items-center gap-3 text-xs">
        <button type="button" onClick={() => onChange({ soldOutOn: soldOut ? "" : today })} className={`rounded-full px-2.5 py-1 font-medium ring-1 ${soldOut ? "bg-red-50 text-red-700 ring-red-200" : "bg-white text-stone-600 ring-stone-300"}`}>
          {soldOut ? "Sold out today ✕" : "Sold out today?"}
        </button>
        {!more && (
          <button type="button" onClick={() => setMore(true)} className="text-stone-500 underline">
            + description
          </button>
        )}
        <button type="button" onClick={onDelete} className="ml-auto text-stone-500 hover:text-red-700" aria-label={`Delete ${item.name || "item"}`}>
          🗑 Delete
        </button>
      </div>
    </div>
  );
}

function MenuTab({ sections, setSections, today }) {
  const [paste, setPaste] = useState("");
  const [showPaste, setShowPaste] = useState(sections.length === 0);
  const total = sections.reduce((a, s) => a + s.items.length, 0);
  const patchSection = (id, fn) => setSections((all) => all.map((s) => (s.id === id ? fn(s) : s)));
  const move = (i, d) =>
    setSections((all) => {
      const j = i + d;
      if (j < 0 || j >= all.length) return all;
      const c = [...all];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });

  function importText() {
    const parsed = parseMenuText(paste);
    if (!parsed.length) return;
    setSections((all) => [...all, ...parsed].slice(0, LIMITS.sections));
    setPaste("");
    setShowPaste(false);
  }

  return (
    <div className="space-y-4">
      {showPaste ? (
        <div className={`${card} space-y-3`}>
          <div>
            <p className="font-semibold">Paste your menu</p>
            <p className="text-sm text-muted">One item per line with its price. A line ending in “:” starts a new section.</p>
          </div>
          <textarea
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            rows={8}
            placeholder={"Starters:\nPaneer Tikka - 220\nVeg Spring Roll 140\n\nMain course:\nDal Makhani ₹260\nButter Naan 45"}
            className={`${smallInputClass} font-mono`}
          />
          <div className="flex gap-2">
            <button type="button" onClick={importText} disabled={!paste.trim()} className={btnPrimary}>
              Add to my menu
            </button>
            {sections.length > 0 && (
              <button type="button" onClick={() => setShowPaste(false)} className={btnSecondary}>
                Cancel
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setSections((all) => (all.length < LIMITS.sections ? [...all, { id: newId(), name: "New section", items: [] }] : all))} className={btnPrimary}>
            + Add section
          </button>
          <button type="button" onClick={() => setShowPaste(true)} className={btnSecondary}>
            📋 Paste a list
          </button>
          <span className="ml-auto self-center text-xs text-muted">{total} of {LIMITS.items} items</span>
        </div>
      )}

      {sections.map((s, i) => (
        <section key={s.id} className={`${card} space-y-3`}>
          <div className="flex items-center gap-2">
            <input value={s.name} maxLength={LIMITS.name} onChange={(e) => patchSection(s.id, (x) => ({ ...x, name: e.target.value }))} className={`${smallInputClass} flex-1 !text-base font-semibold`} aria-label="Section name" />
            <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="rounded-lg border border-stone-300 px-2 py-1.5 text-sm disabled:opacity-30" aria-label="Move section up">
              ↑
            </button>
            <button type="button" onClick={() => move(i, 1)} disabled={i === sections.length - 1} className="rounded-lg border border-stone-300 px-2 py-1.5 text-sm disabled:opacity-30" aria-label="Move section down">
              ↓
            </button>
            <button
              type="button"
              onClick={() => (s.items.length === 0 || confirm(`Delete “${s.name}” and its ${s.items.length} item(s)?`)) && setSections((all) => all.filter((x) => x.id !== s.id))}
              className="rounded-lg border border-stone-300 px-2 py-1.5 text-sm text-red-700"
              aria-label="Delete section"
            >
              🗑
            </button>
          </div>
          <div className="space-y-2">
            {s.items.map((it) => (
              <ItemRow
                key={it.id}
                item={it}
                today={today}
                onChange={(p) => patchSection(s.id, (x) => ({ ...x, items: x.items.map((y) => (y.id === it.id ? { ...y, ...p } : y)) }))}
                onDelete={() => patchSection(s.id, (x) => ({ ...x, items: x.items.filter((y) => y.id !== it.id) }))}
              />
            ))}
          </div>
          <button
            type="button"
            disabled={total >= LIMITS.items}
            onClick={() => patchSection(s.id, (x) => ({ ...x, items: [...x.items, { id: newId(), name: "", price: "", desc: "", veg: "", soldOutOn: "" }] }))}
            className="w-full rounded-xl border border-dashed border-stone-300 py-2.5 text-sm font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-50"
          >
            + Add item
          </button>
        </section>
      ))}
      {sections.length === 0 && !showPaste && <p className="rounded-2xl bg-stone-50 p-6 text-center text-sm text-muted">Your menu is empty. Add a section, or paste a list.</p>}
      <p className="text-xs text-muted">Items without a name are dropped when saving. Prices are free text, e.g. 120, 120/180 or “Market price”.</p>
    </div>
  );
}

function InfoTab({ page, set }) {
  const hours = page.hours;
  const setDay = (i, p) => set({ hours: hours.map((h, j) => (j === i ? { ...h, ...p } : h)) });
  const copyToAll = (i) => set({ hours: hours.map((h) => ({ ...hours[i], closed: h.closed })) });
  return (
    <div className="space-y-4">
      <section className={`${card} space-y-4`}>
        <label className="block">
          <span className="text-sm font-medium">Tagline</span>
          <input value={page.tagline} maxLength={LIMITS.tagline} onChange={(e) => set({ tagline: e.target.value })} placeholder="e.g. Fresh sweets since 1985" className={`${smallInputClass} mt-1`} />
        </label>
        <label className="block">
          <span className="text-sm font-medium">About your shop</span>
          <textarea value={page.about} maxLength={LIMITS.about} rows={4} onChange={(e) => set({ about: e.target.value })} placeholder="A few friendly lines about what you do." className={`${smallInputClass} mt-1`} />
          <span className="text-xs text-muted">{page.about.length}/{LIMITS.about}</span>
        </label>
        <label className="block">
          <span className="text-sm font-medium">Address</span>
          <input value={page.address} maxLength={LIMITS.address} onChange={(e) => set({ address: e.target.value })} placeholder="Shop 4, Main Road, Surat" className={`${smallInputClass} mt-1`} />
        </label>
      </section>

      <section className={`${card} space-y-3`}>
        <p className="font-semibold">Opening hours</p>
        {hours.map((h, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2">
            <span className="w-24 text-sm">{DAY_NAMES[i]}</span>
            <Toggle on={!h.closed} onChange={(v) => setDay(i, { closed: !v })} label={`${DAY_NAMES[i]} open`} />
            {h.closed ? (
              <span className="text-sm text-muted">Closed</span>
            ) : (
              <>
                <input type="time" value={h.open} onChange={(e) => setDay(i, { open: e.target.value })} className={`${smallInputClass} !w-28`} aria-label={`${DAY_NAMES[i]} opens`} />
                <span className="text-muted">–</span>
                <input type="time" value={h.close} onChange={(e) => setDay(i, { close: e.target.value })} className={`${smallInputClass} !w-28`} aria-label={`${DAY_NAMES[i]} closes`} />
                {i === 0 && (
                  <button type="button" onClick={() => copyToAll(0)} className="text-xs text-stone-500 underline">
                    same for all days
                  </button>
                )}
              </>
            )}
          </div>
        ))}
        <p className="text-xs text-muted">Customers see “Open now” or “Closed · opens 9 am” automatically (India time).</p>
      </section>

      <section className={`${card} space-y-3`}>
        <p className="font-semibold">Look</p>
        <div className="flex flex-wrap gap-2">
          {Object.entries(ACCENTS).map(([id, a]) => (
            <button
              key={id}
              type="button"
              onClick={() => set({ accent: id })}
              aria-pressed={page.accent === id}
              className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ring-1 ${page.accent === id ? "bg-white ring-2 ring-ink" : "bg-stone-50 ring-stone-300"}`}
            >
              <span className="size-4 rounded-full" style={{ background: a.main }} />
              {a.label}
            </button>
          ))}
        </div>
        <label className="flex items-center justify-between gap-3 pt-1">
          <span className="text-sm">Show a “Chat on WhatsApp” button <span className="text-muted">(uses your shop phone number, if it’s an Indian mobile)</span></span>
          <Toggle on={page.showWhatsApp} onChange={(v) => set({ showWhatsApp: v })} label="Show WhatsApp button" />
        </label>
      </section>
    </div>
  );
}

function ShareTab({ page, set, urls, qr, shopName }) {
  const row = "flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 ring-1 ring-stone-200";
  return (
    <div className="space-y-4">
      <section className={`${card} space-y-4`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-semibold">🍽️ Digital menu</p>
            <p className="text-xs text-muted">Customers scan the table QR to see it.</p>
          </div>
          <Toggle on={page.menuPublished} onChange={(v) => set({ menuPublished: v })} label="Publish menu" />
        </div>
        <div className={row}>
          <span className="min-w-0 flex-1 truncate text-sm">{urls.menu}</span>
          <CopyButton text={urls.menu} />
          <a href={urls.menu} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-brand-700 underline">
            Open
          </a>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr.menu} alt="Menu QR code" width={132} height={132} className="rounded-xl ring-1 ring-stone-200" />
          <div className="space-y-2 text-sm">
            <a href={qr.menu} download="menu-qr.png" className={btnSecondary}>
              ⬇ Download QR
            </a>
            <button type="button" onClick={() => window.print()} className={`${btnSecondary} block`}>
              🖨 Print table card
            </button>
          </div>
        </div>
      </section>

      <section className={`${card} space-y-4`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-semibold">🏪 Shop page</p>
            <p className="text-xs text-muted">Put this link in your Instagram or Facebook bio.</p>
          </div>
          <Toggle on={page.published} onChange={(v) => set({ published: v })} label="Publish shop page" />
        </div>
        {[
          ["Instagram bio link", urls.shopIg],
          ["Facebook link", urls.shopFb],
          ["Plain link", urls.shop],
        ].map(([label, u]) => (
          <div key={label}>
            <p className="mb-1 text-xs font-medium text-muted">{label}</p>
            <div className={row}>
              <span className="min-w-0 flex-1 truncate text-sm">{u}</span>
              <CopyButton text={u} />
            </div>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr.shop} alt="Shop page QR code" width={132} height={132} className="rounded-xl ring-1 ring-stone-200" />
          <a href={qr.shop} download="shop-page-qr.png" className={btnSecondary}>
            ⬇ Download QR
          </a>
        </div>
        <p className="text-xs text-muted">Visits from the Instagram and Facebook links are counted on your Offers page.</p>
      </section>

      {/* Table card: only this prints. */}
      <style>{`@media print{body *{visibility:hidden}#table-card,#table-card *{visibility:visible}#table-card{position:fixed;inset:0;display:flex!important}}`}</style>
      <div id="table-card" className="hidden flex-col items-center justify-center gap-6 bg-white p-10 text-center">
        <p className="text-5xl font-bold">{shopName}</p>
        <p className="text-2xl text-stone-600">Scan to see our menu</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr.menu} alt="" width={420} height={420} />
        <p className="text-lg text-stone-500">Point your phone camera at the code</p>
      </div>
    </div>
  );
}

export default function ShopPageEditor({ title = "Shop", shopName, initial, urls, qr, hasPhone }) {
  const [tab, setTab] = useState("menu");
  const [page, setPage] = useState(initial);
  const [status, setStatus] = useState("saved"); // saved | dirty | saving | error
  const [err, setErr] = useState("");
  const [canRetry, setCanRetry] = useState(false); // the failure was the network or the server, not something the owner typed
  const [retryTick, setRetryTick] = useState(0); // bumped to try the save again after a failure
  const saved = useRef(JSON.stringify(initial)); // what is already stored
  const seq = useRef(0);
  const today = istNow().date;
  useBackLayers(tab === "menu" ? 0 : 1, () => setTab("menu")); // Back returns to the menu tab, not out of the page

  // Leaving the page (a header tab, Back, closing the tab) within a second of the last edit must not lose it.
  const latest = useRef(page);
  useEffect(() => {
    latest.current = page;
  });
  useEffect(() => {
    const flush = () => {
      const body = JSON.stringify(latest.current);
      if (body === saved.current) return;
      saved.current = body;
      fetch("/api/dashboard/shop-page", { method: "PUT", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  const set = (p) => setPage((x) => ({ ...x, ...p }));
  const setSections = (fn) => setPage((x) => ({ ...x, sections: typeof fn === "function" ? fn(x.sections) : fn }));

  // Save a moment after the owner stops typing.
  useEffect(() => {
    const body = JSON.stringify(page);
    if (body === saved.current) {
      // nothing changed (also on first load), or the last change was undone before it was sent
      setStatus("saved");
      setErr("");
      return;
    }
    setStatus("dirty");
    const t = setTimeout(async () => {
      const mine = ++seq.current;
      setStatus("saving");
      saved.current = null; // until the answer is here it isn't known what is stored: a change undone meanwhile must be sent too
      const res = await fetch("/api/dashboard/shop-page", { method: "PUT", headers: { "Content-Type": "application/json" }, body }).catch(() => null);
      if (mine !== seq.current) return;
      if (res?.ok) {
        saved.current = body;
        setStatus("saved");
        setErr("");
      } else {
        setStatus("error");
        setCanRetry(!res || res.status >= 500);
        setErr((await res?.json().catch(() => ({})))?.error || "Couldn’t save. Check your internet.");
      }
    }, 900);
    return () => clearTimeout(t);
  }, [page, retryTick]);

  // A failed save (a dropped signal, a hiccup) tries again by itself every few seconds and as soon as the phone is back online.
  useEffect(() => {
    if (status !== "error" || !canRetry) return;
    const again = () => setRetryTick((n) => n + 1);
    const t = setTimeout(again, 6000);
    window.addEventListener("online", again);
    return () => {
      clearTimeout(t);
      window.removeEventListener("online", again);
    };
  }, [status, canRetry, retryTick]);

  const pill = {
    saved: ["Saved ✓", "bg-emerald-50 text-emerald-800 ring-emerald-200"],
    dirty: ["Unsaved…", "bg-stone-100 text-stone-600 ring-stone-200"],
    saving: ["Saving…", "bg-stone-100 text-stone-600 ring-stone-200"],
    error: ["Not saved", "bg-red-50 text-red-700 ring-red-200"],
  }[status];

  return (
    <div className="space-y-5">
      <PageHead
        icon="🏪"
        title={title}
        sub="Your menu and mini website. ⭐ Premium"
        action={
          <span className={`rounded-full px-3 py-1 text-xs font-medium ring-1 ${pill[1]}`} role="status">
            {pill[0]}
          </span>
        }
      />
      {err && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">
          <span className="min-w-0 flex-1">{err}{canRetry ? " We’ll keep trying." : ""}</span>
          <button type="button" onClick={() => setRetryTick((n) => n + 1)} className="rounded-lg bg-white px-3 py-1 text-xs font-semibold text-red-700 ring-1 ring-red-200">
            Try again now
          </button>
        </p>
      )}
      {!hasPhone && (
        <ShopPhoneCard phone="" title="📞 Add your shop phone number" hint="Customers then get Call and WhatsApp buttons on your shop page." />
      )}

      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-stone-100 p-1" role="tablist">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`rounded-xl px-2 py-2 text-sm font-medium ${tab === id ? "bg-white shadow-sm" : "text-stone-600"}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "menu" && <MenuTab sections={page.sections} setSections={setSections} today={today} />}
      {tab === "info" && <InfoTab page={page} set={set} />}
      {tab === "share" && <ShareTab page={page} set={set} urls={urls} qr={qr} shopName={shopName} />}
    </div>
  );
}
