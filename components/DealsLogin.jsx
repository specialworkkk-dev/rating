"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const fill = (text, vars) => Object.entries(vars).reduce((t, [k, v]) => t.replaceAll(`{${k}}`, String(v)), text);

/**
 * The one text box: the password the admin set for this shop.
 * After 5 wrong passwords the box waits 30 seconds (the server counts, so a page refresh does not skip it) and shows the
 * admin's help phone number under it. The number stays until the password is typed right. `initial` is what the server
 * already knows when the page opens: { wait, showHelp, help }.
 */
export default function DealsLogin({ slug, shopName, w, initial = { wait: 0, showHelp: false, help: "" }, look = false }) {
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [wait, setWait] = useState(initial.wait || 0); // seconds still locked
  const [showHelp, setShowHelp] = useState(Boolean(initial.showHelp));
  const [help, setHelp] = useState(initial.help || "");
  const input = useRef(null);
  const locked = wait > 0;

  // Count the lock down. When it ends the box is usable again and the cursor goes back into it.
  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);
  useEffect(() => {
    if (!locked && input.current && document.activeElement === document.body) input.current.focus();
  }, [locked]);

  async function submit(e) {
    e.preventDefault();
    if (locked) return;
    setBusy(true);
    setErr(null);
    let opening = false; // signed in: the button stays busy until the page takes its place
    try {
      const res = await fetch("/api/deals-access/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, password: pw }) });
      if (res.ok) {
        opening = true;
        return router.refresh();
      }
      const json = await res.json().catch(() => ({}));
      if (typeof json.wait === "number") {
        // A wrong password (or a lock still running): the server says how long to wait and whether to show the help number.
        setWait(json.wait);
        if (json.showHelp) {
          setShowHelp(true);
          setHelp(json.help || "");
        }
        setPw("");
        setErr(json.wait > 0 ? null : w.dlWrongPw);
        return;
      }
      setErr(res.status === 429 ? w.dlTooMany : res.status >= 500 ? w.dlNoNet : w.dlWrongPw);
    } catch {
      setErr(w.dlNoNet);
    } finally {
      if (!opening) setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-sm space-y-4 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-stone-200">
      <div className="space-y-1 text-center">
        <p className="text-4xl" aria-hidden="true">🏷️</p>
        {!look && <h1 className="text-xl font-bold">{shopName}</h1>}
        <p className={look ? "text-lg font-bold" : "text-sm text-stone-600"}>{w.dlLoginHint}</p>
      </div>
      <div className="relative">
        <input
          ref={input}
          type={show ? "text" : "password"}
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          autoFocus
          disabled={locked}
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={72}
          aria-label={w.dlPwLabel}
          placeholder={w.dlPwLabel}
          className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3.5 pr-20 text-lg outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 disabled:bg-stone-100"
        />
        <button type="button" onClick={() => setShow((v) => !v)} aria-pressed={show} className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-lg px-3 py-2.5 text-sm font-semibold text-stone-600">
          {show ? w.dlHide : w.dlShow}
        </button>
      </div>
      {locked && (
        <p role="alert" data-testid="lock-note" className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
          {fill(w.dlLocked, { n: wait })}
        </p>
      )}
      {err && !locked && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{err}</p>}
      <button disabled={busy || locked || !pw} className="w-full rounded-2xl bg-ink py-3.5 text-base font-bold text-white disabled:opacity-60">
        {busy ? w.dlOpening : w.dlOpen}
      </button>
      {showHelp && (
        <div data-testid="help-box" className="space-y-2 rounded-2xl bg-sky-50 px-4 py-3 text-center ring-1 ring-sky-200">
          <p className="text-sm text-sky-950">{help ? w.dlForgot : w.dlForgotNone}</p>
          {help && (
            <a href={`tel:${help.replace(/[^\d+]/g, "")}`} className="flex items-center justify-center gap-2 rounded-xl bg-sky-600 py-3 text-base font-bold text-white active:scale-[0.98]">
              📞 {w.dlCallNow} · {help}
            </a>
          )}
        </div>
      )}
    </form>
  );
}
