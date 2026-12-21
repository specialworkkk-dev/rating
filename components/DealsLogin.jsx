"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** The one text box: the password the admin set for this shop. */
export default function DealsLogin({ slug, shopName, w }) {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/deals-access/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, password: pw }) });
      if (res.ok) return router.refresh();
      setErr(res.status === 429 ? w.dlTooMany : res.status >= 500 ? w.dlNoNet : w.dlWrongPw);
    } catch {
      setErr(w.dlNoNet);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
      <div className="space-y-1 text-center">
        <p className="text-4xl" aria-hidden="true">🏷️</p>
        <h1 className="text-xl font-bold">{shopName}</h1>
        <p className="text-sm text-stone-600">{w.dlLoginHint}</p>
      </div>
      <div className="relative">
        <input
          type={show ? "text" : "password"}
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          autoFocus
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={72}
          aria-label={w.dlPwLabel}
          placeholder={w.dlPwLabel}
          className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3.5 pr-20 text-lg outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
        />
        <button type="button" onClick={() => setShow((v) => !v)} aria-pressed={show} className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-lg px-3 py-2.5 text-sm font-semibold text-stone-600">
          {show ? w.dlHide : w.dlShow}
        </button>
      </div>
      {err && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{err}</p>}
      <button disabled={busy || !pw} className="w-full rounded-2xl bg-ink py-3.5 text-base font-bold text-white disabled:opacity-60">
        {busy ? w.dlOpening : w.dlOpen}
      </button>
    </form>
  );
}
