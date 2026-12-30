"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { withPhotoImage } from "@/lib/readPhoto";
import { googleReviewUrl } from "@/lib/shop";
import { slugify } from "@/lib/shopInput";
import { btnPrimary, btnSecondary, card, smallInputClass as input } from "./ui";
import { useFromServer } from "./useFromServer";

const PLACE_ID_FINDER =
  "https://developers.google.com/maps/documentation/javascript/examples/places-placeid-finder";

/** A logo picked on the phone, as a small picture (PNG keeps see-through areas). An SVG, or a picture that is already small, is sent as it is. */
async function smallLogo(file, max = 600) {
  if (file.type === "image/svg+xml" || (file.size < 300_000 && file.type === "image/png")) return file;
  return withPhotoImage(file, async (img) => {
    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;
    if (!(w0 > 0 && h0 > 0)) throw new Error("That file isn’t a picture we can read.");
    const scale = Math.min(1, max / Math.max(w0, h0));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w0 * scale));
    canvas.height = Math.max(1, Math.round(h0 * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("That file isn’t a picture we can read.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = (type, q) => new Promise((resolve) => canvas.toBlob(resolve, type, q));
    let out = await blob("image/png");
    if (!out || out.type !== "image/png" || out.size > 1_500_000) {
      // A photo-like logo is smaller as JPEG (white behind any see-through part).
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      out = await blob("image/jpeg", 0.88);
    }
    if (!out) throw new Error("That file isn’t a picture we can read.");
    return new File([out], out.type === "image/png" ? "logo.png" : "logo.jpg", { type: out.type });
  });
}

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="text-sm font-medium">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

/** The boxes of the edit form, as the shop has them. */
const boxesOf = (shop) => ({
  name: shop?.name || "",
  slug: shop?.slug || "",
  googlePlaceId: shop?.googlePlaceId || "",
  logoUrl: shop?.logoUrl || "",
  alertEmail: shop?.alertEmail || "",
});

export default function ShopForm({ shop, canPlan = true, lariOn = false }) {
  const router = useRouter();
  const editing = Boolean(shop);
  const [f, setF] = useState({ ...boxesOf(shop), ...(shop ? {} : { monthlyPrice: "499", contactName: "", contactPhone: "" }) });
  const [slugTouched, setSlugTouched] = useState(editing);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState(null); // { type: "error" | "ok", text }
  const [start, setStart] = useState(() => boxesOf(shop)); // what the boxes held before the admin touched them
  useFromServer(boxesOf(shop), () => {
    if (!editing) return;
    const now = boxesOf(shop);
    // A box the admin has typed in keeps their words; the others take the new value.
    setF((mine) => Object.fromEntries(Object.entries(now).map(([k, v]) => [k, mine[k] === start[k] ? v : mine[k]])));
    setStart(now);
  });

  const set = (k) => (e) => {
    const v = e.target.value;
    setF((prev) => ({
      ...prev,
      [k]: v,
      ...(k === "name" && !slugTouched ? { slug: slugify(v) } : {}),
    }));
  };

  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    setMsg(null);
    try {
      // A phone photo is several MB: make it a small picture first (a logo never needs more), so the upload is quick and under the limit.
      const ready = await smallLogo(file);
      const body = new FormData();
      body.append("file", ready);
      const res = await fetch("/api/admin/upload", { method: "POST", body });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || (res.status === 413 ? "That picture is too big. Try a smaller one." : "Upload failed. Please try again."));
      setF((prev) => ({ ...prev, logoUrl: json.url }));
      // The new logo is only in this form until it is saved.
      setMsg({ type: "ok", text: editing ? "Logo uploaded. Tap “Save changes” to use it." : "Logo uploaded. It is used when you create the shop." });
    } catch (err) {
      setMsg({ type: "error", text: err instanceof TypeError ? "Couldn’t reach the server. Check the internet and try again." : err.message || "Upload failed" });
    } finally {
      setUploading(false);
    }
  }

  async function save(e) {
    e.preventDefault();
    setMsg(null);
    // Only what was changed is sent, so saving one box can't undo another admin's change to the rest.
    const changed = Object.fromEntries(Object.entries(f).filter(([k, v]) => v !== start[k]));
    if (editing && !Object.keys(changed).length) return setMsg({ type: "ok", text: "Saved" });
    setBusy(true);
    const res = await fetch(editing ? `/api/admin/shops/${shop.id}` : "/api/admin/shops", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editing ? changed : canPlan ? { ...f, monthlyPrice: Number(f.monthlyPrice) } : (({ monthlyPrice, ...rest }) => rest)(f)), // eslint-disable-line no-unused-vars
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setMsg({ type: "error", text: json?.error || "Couldn’t save" });
    if (editing) {
      setMsg({ type: "ok", text: "Saved" });
      const saved = boxesOf(json.shop);
      setF(saved);
      setStart(saved);
      router.refresh();
    } else {
      router.push(`/app/admin/shops/${json.shop.id}?created=1`);
    }
  }

  const testUrl = googleReviewUrl(f.googlePlaceId.trim());
  const slugChanged = editing && f.slug !== shop.slug;

  return (
    <form onSubmit={save} className={`${card} space-y-4`}>
      <h2 className="font-semibold">{editing ? "Shop details" : "New shop"}</h2>

      <Field label="Shop name">
        <input required value={f.name} onChange={set("name")} maxLength={80} className={input} />
      </Field>

      <Field
        label="Link name"
        hint={
          slugChanged
            ? `⚠ Changing this breaks QR codes that are already printed.${lariOn ? " The vendor’s products link changes too: send them the new link, and the password will be asked again." : ""}`
            : `Rating page: /r/${f.slug || "…"}`
        }
      >
        <input
          required
          value={f.slug}
          onChange={(e) => {
            setSlugTouched(true);
            set("slug")(e);
          }}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          minLength={3}
          maxLength={60}
          className={input}
        />
      </Field>

      <Field
        label="Google Place ID"
        hint={
          <>
            Find it with Google’s{" "}
            <a href={PLACE_ID_FINDER} target="_blank" rel="noopener noreferrer" className="underline">
              Place ID Finder
            </a>
            .
            {testUrl && (
              <>
                {" "}
                <a href={testUrl} target="_blank" rel="noopener noreferrer" className="underline">
                  Test the review link ↗
                </a>
              </>
            )}
          </>
        }
      >
        <input
          value={f.googlePlaceId}
          onChange={set("googlePlaceId")}
          placeholder="ChIJ…"
          className={`${input} font-mono`}
        />
      </Field>

      <Field label="Logo" hint="Upload (PNG/JPG/WebP/SVG, under 2 MB) or paste an https:// image link.">
        <div className="flex items-center gap-3">
          {f.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={f.logoUrl} alt="" className="size-12 shrink-0 rounded-lg object-cover ring-1 ring-stone-200" />
          ) : (
            <div className="size-12 shrink-0 rounded-lg bg-stone-100" />
          )}
          <input value={f.logoUrl} onChange={set("logoUrl")} placeholder="https://…" className={input} />
          <label className={`${btnSecondary} shrink-0 cursor-pointer`}>
            {uploading ? "Uploading…" : "Upload"}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={upload} className="hidden" />
          </label>
        </div>
      </Field>

      {!editing && canPlan && (
        <Field label="Monthly price" hint="What this shop will pay after the free trial. You can change it any time.">
          <span className="flex w-48 items-center rounded-lg border border-stone-300 bg-white focus-within:border-brand-500">
            <span className="pl-3 text-sm text-muted">₹</span>
            <input
              type="number"
              min={0}
              max={1000000}
              step={1}
              inputMode="numeric"
              required
              value={f.monthlyPrice}
              onChange={set("monthlyPrice")}
              className="w-full bg-transparent px-2 py-2 text-sm tabular-nums outline-none"
            />
            <span className="pr-3 text-sm text-muted">/mo</span>
          </span>
        </Field>
      )}

      {!editing && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Owner’s name (optional)">
            <input value={f.contactName} onChange={set("contactName")} maxLength={80} placeholder="e.g. Ramesh Sharma" autoComplete="off" className={input} />
          </Field>
          <Field label="Owner’s mobile (optional)" hint="So you can call them. Only you see it.">
            <input value={f.contactPhone} onChange={set("contactPhone")} type="tel" inputMode="tel" maxLength={20} placeholder="98765 43210" autoComplete="off" className={input} />
          </Field>
        </div>
      )}

      <Field label="Alert email" hint="Where bad-rating alerts go. Defaults to the owner’s login email.">
        <input type="email" value={f.alertEmail} onChange={set("alertEmail")} className={input} />
      </Field>

      <div className="flex items-center gap-3">
        <button type="submit" disabled={busy || uploading} className={btnPrimary}>
          {busy ? "Saving…" : editing ? "Save changes" : "Create shop (15-day trial)"}
        </button>
        {msg && (
          <p className={`text-sm ${msg.type === "error" ? "text-red-600" : "text-emerald-700"}`} role="status">
            {msg.text}
          </p>
        )}
      </div>
    </form>
  );
}
