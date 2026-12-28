"use client";

import { useState } from "react";
import { btnSecondary } from "@/components/ui";
import { VENDOR_LANGS, vendorMessage, whatsappLink } from "@/lib/vendorMessage";

/**
 * The message to send a new vendor: link + password (+ the number to call if they forget it), in Gujarati, Hindi or English,
 * with Copy and an "Open in WhatsApp" button. The password is only known right after it was set, so this shows only then.
 */
export default function VendorMessage({ shopName, link, password, help = "", phone = "", defaultLang = "gu" }) {
  const [lang, setLang] = useState(defaultLang);
  const [copied, setCopied] = useState(false);
  const text = vendorMessage({ lang, shopName, link, password, help });

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  return (
    <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3" data-testid="vendor-message">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm font-semibold">Message for the vendor</p>
        <div className="flex gap-1" role="group" aria-label="Message language">
          {VENDOR_LANGS.map((l) => (
            <button key={l.id} type="button" lang={l.id} aria-pressed={lang === l.id} onClick={() => setLang(l.id)} className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${lang === l.id ? "bg-ink text-white ring-ink" : "bg-white text-stone-700 ring-stone-300"}`}>
              {l.label}
            </button>
          ))}
        </div>
      </div>
      <textarea readOnly value={text} rows={13} lang={lang} onFocus={(e) => e.target.select()} className="w-full rounded-lg border border-stone-300 bg-white p-2 text-sm" aria-label="Message to send" data-testid="vendor-message-text" />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={copy} className={`${btnSecondary} !px-3 !py-1.5 !text-xs`}>{copied ? "Copied" : "Copy message"}</button>
        <a href={whatsappLink(phone, text)} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white" data-testid="vendor-whatsapp">
          Open in WhatsApp{phone ? "" : " (choose the person)"}
        </a>
      </div>
      <p className="text-xs text-muted">The password is in this message only now. After you leave this page it can’t be shown again (you can set a new one).</p>
    </div>
  );
}
