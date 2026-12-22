"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import CopyButton from "./CopyButton";
import { btnSecondary, card } from "./ui";

/** Admin: the signed rating QR for one shop (for example a shop with no Google listing). Off until switched on here. */
export default function SignedQrPanel({ shopId, on: initialOn, version: initialVersion, hasGoogle, signedUrl }) {
  const router = useRouter();
  const [on, setOn] = useState(initialOn);
  const [version, setVersion] = useState(initialVersion);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);

  async function send(body, okText) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/shops/${shopId}/signed-qr`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setOn(json.qrSigned);
      setVersion(json.qrVersion);
      setMsg({ ok: true, text: okText });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${card} space-y-3`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold">🔏 Signed rating QR</h2>
          <p className="mt-1 text-xs text-muted">
            For shops that are not on Google (or any shop you want to protect). The printed QR carries a key only we can make. Only ratings that start from that QR can count toward the RBT burn. Ratings and feedback are saved and shown to the owner exactly as before, with or without it.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Signed rating QR"
          disabled={busy}
          onClick={() => send({ on: !on }, on ? "Switched off. The QR is the plain link again." : "Switched on. Download the shop’s poster again: its QR now carries the key.")}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${on ? "bg-emerald-600" : "bg-stone-300"}`}
        >
          <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-6" : "translate-x-1"}`} />
        </button>
      </div>
      {on && (
        <>
          <ul className="list-disc space-y-1 pl-5 text-xs text-stone-700">
            <li>Give the owner the new poster from this page (or from their own dashboard). Old prints without the key still collect ratings, but those ratings do not count toward the burn.</li>
            {!hasGoogle && <li>This shop has no Google listing, so its daily burn limit is half the normal limit.</li>}
            <li>QR version {version}. A printed QR can be photographed and copied, so the daily limit per shop and one rating per phone still apply.</li>
          </ul>
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted">Signed link (for NFC cards)</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 rounded-lg bg-stone-100 px-3 py-2 text-xs break-all">{signedUrl}</code>
              <CopyButton text={signedUrl} />
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => window.confirm("Make a new QR? Every poster already printed stops counting toward the burn (it still collects ratings).") && send({ rotate: true }, "A new QR is ready. Download and print the new poster.")}
            className={btnSecondary}
          >
            Replace the QR (a lost or copied one)
          </button>
        </>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </section>
  );
}
