"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnPrimary, smallInputClass } from "@/components/ui";

/** Admin → Shops: the phone shops see in the "plan ends soon" pop-up (Call and WhatsApp), and on the "plan ended" screen. */
export default function SupportPhoneRow({ phone, changed }) {
  const router = useRouter();
  const [value, setValue] = useState(phone || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/admin/settings/support-phone", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: value }) }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setMsg({ type: "error", text: json?.error || "Couldn’t save" });
    setValue(json.phone);
    setMsg({ type: "ok", text: json.phone ? "Saved. Shops see this number from now on." : "Removed." });
    router.refresh();
  }

  return (
    <form onSubmit={save} className={`rounded-2xl p-4 ring-1 ${phone ? "bg-white ring-stone-200" : "bg-amber-50 ring-amber-300"}`}>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="support-phone" className="min-w-0 flex-1 basis-56 text-sm">
          <span className="block font-semibold">📞 Phone shops call to renew</span>
          <span className="block text-xs text-muted">
            Shown in the pop-up a week before a plan or trial ends, and when it has ended. Shops get Call and WhatsApp buttons.
            {!phone && <b className="text-amber-900"> Not set yet, so shops see “contact your account manager” only.</b>}
          </span>
        </label>
        <input id="support-phone" inputMode="tel" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} placeholder="98765 43210" className={`${smallInputClass} !w-44`} />
        <button type="submit" disabled={busy || value.trim() === (phone || "")} className={btnPrimary}>
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
      {msg && (
        <p role={msg.type === "error" ? "alert" : "status"} className={`mt-2 text-sm ${msg.type === "error" ? "text-red-700" : "text-emerald-700"}`}>
          {msg.text}
        </p>
      )}
      {changed && !msg && <p className="mt-2 text-xs text-muted">Last changed {changed}.</p>}
    </form>
  );
}
