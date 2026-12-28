"use client";

// Small things the three parts of the admin Boost page share.

export const inr = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
export const day = (d) => (d ? new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");

export function Switch({ on, label, disabled, onClick, testid }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={onClick} data-testid={testid} className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${on ? "bg-emerald-600" : "bg-stone-300"}`}>
      <span className={`inline-block size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-6" : "translate-x-1"}`} />
    </button>
  );
}

/** Ask the server; returns its answer, or throws an Error with its message. */
export async function call(url, method, body) {
  const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Couldn’t save");
  return json;
}

/** A message line (green when it went well, red when not). */
export function Note({ msg, testid }) {
  if (!msg) return null;
  return (
    <p role={msg.ok ? "status" : "alert"} className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`} data-testid={testid}>
      {msg.text}
    </p>
  );
}

/** A numbered circle for steps. */
export function Num({ n, done = false, on = false }) {
  return (
    <span className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold ${done ? "bg-emerald-600 text-white" : on ? "bg-sky-600 text-white" : "bg-stone-300 text-stone-800"}`} aria-hidden="true">
      {done ? "✓" : n}
    </span>
  );
}
