"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnSecondary, card } from "./ui";

const input = "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm";

/** Instagram and Facebook links shown on the rating page and on offer pages (optional). */
export default function ShopSocialCard({ instagram, facebook }) {
  const router = useRouter();
  const [ig, setIg] = useState(instagram || "");
  const [fb, setFb] = useState(facebook || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/dashboard/social", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instagram: ig, facebook: fb }),
    }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setMsg({ type: "error", text: json?.error || "Couldn’t save" });
    setIg(json.instagram);
    setFb(json.facebook);
    setMsg({ type: "ok", text: "✓ Saved. These buttons now show on your rating page and offers." });
    router.refresh();
  }

  return (
    <form onSubmit={save} className={`${card} space-y-2`}>
      <h2 className="font-semibold">📸 Instagram &amp; Facebook buttons</h2>
      <p className="text-xs text-muted">
        Shown to every customer on your rating page (after they scan the QR) and on your offer pages. Paste your page link or your @username. Leave empty to hide.
      </p>
      <label className="block">
        <span className="text-xs font-medium text-muted">Instagram</span>
        <input value={ig} onChange={(e) => setIg(e.target.value)} type="text" inputMode="url" maxLength={300} placeholder="@yourshop or instagram.com/yourshop" className={input} />
      </label>
      <label className="block">
        <span className="text-xs font-medium text-muted">Facebook</span>
        <input value={fb} onChange={(e) => setFb(e.target.value)} type="text" inputMode="url" maxLength={300} placeholder="facebook.com/yourshop" className={input} />
      </label>
      <button type="submit" disabled={busy} className={btnSecondary}>
        {busy ? "Saving…" : "Save"}
      </button>
      {msg && <p className={`text-sm ${msg.type === "error" ? "text-red-600" : "text-emerald-700"}`}>{msg.text}</p>}
    </form>
  );
}
