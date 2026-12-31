"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import CopyButton from "./CopyButton";
import { btnPrimary, btnSecondary, card, fmtDateTime } from "./ui";
import { ERROR_APPS } from "@/lib/errorLogCore";
import { fmtNum } from "@/lib/format";

const STATUS = { new: ["New", "bg-red-100 text-red-800"], back: ["Came back", "bg-amber-100 text-amber-900"], solved: ["Solved", "bg-emerald-100 text-emerald-800"] };
const KIND = { server: "on the server", phone: "on a phone or computer", job: "in an automatic job" };

/** Everything about one error as plain text, to send to whoever fixes it. */
const asText = (e) =>
  [`Error: ${e.message}`, `Where: ${e.where} (${ERROR_APPS[e.app]?.label || e.app}, ${KIND[e.kind] || e.kind})`, `Happened: ${e.count} times`, `First: ${fmtDateTime(e.firstAt)}`, `Last: ${fmtDateTime(e.lastAt)}`, `App version: ${e.version || "?"}`, e.stack && `\n${e.stack}`].filter(Boolean).join("\n");

export default function AdminErrors({ rows, readAt, canSolveAll, open, solvedTab }) {
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [ask, setAsk] = useState(false);

  async function send(body, what) {
    setBusy(what);
    setErr("");
    try {
      const res = await fetch("/api/admin/errors", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setAsk(false);
      router.refresh();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy("");
    }
  }

  if (!rows.length)
    return (
      <p className={`${card} text-center text-muted`} data-testid="no-errors">
        {solvedTab ? "Nothing marked as solved yet." : "✓ No open errors. When something goes wrong it shows up here."}
      </p>
    );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button type="button" className={btnSecondary} onClick={() => router.refresh()}>↻ Refresh</button>
        {canSolveAll && !ask && <button type="button" className={btnSecondary} onClick={() => setAsk(true)}>Mark all as solved</button>}
        {ask && (
          <span className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm ring-1 ring-amber-200">
            Mark all {fmtNum(open)} as solved? One that happens again comes back.
            <button type="button" className={btnPrimary} disabled={Boolean(busy)} onClick={() => send({ all: true, before: readAt }, "all")}>Yes, all</button>
            <button type="button" className={btnSecondary} onClick={() => setAsk(false)}>No</button>
          </span>
        )}
      </div>
      {err && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">{err}</p>}
      <ul className="space-y-3">
        {rows.map((e) => {
          const [label, tone] = STATUS[e.status];
          const app = ERROR_APPS[e.app] || ERROR_APPS.other;
          return (
            <li key={e.id} className={`${card} space-y-3`} data-testid="error-row">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`rounded-full px-2.5 py-1 font-bold ${tone}`} data-testid="error-status">{label}</span>
                <span className="font-medium text-stone-700"><span aria-hidden="true">{app.icon}</span> {app.label}</span>
                <span className="text-muted">{KIND[e.kind]}</span>
                <b className="ml-auto text-sm tabular-nums" data-testid="error-count">{fmtNum(e.count)} {e.count === 1 ? "time" : "times"}</b>
              </div>
              <div>
                <p className="font-semibold break-words">{e.message}</p>
                <p className="mt-0.5 text-sm break-all text-muted">{e.where}</p>
              </div>
              <p className="text-xs text-muted">
                Last {fmtDateTime(e.lastAt)} · first {fmtDateTime(e.firstAt)}
                {e.status === "solved" && ` · solved ${fmtDateTime(e.solvedAt)}${e.solvedBy ? ` by ${e.solvedBy}` : ""}`}
              </p>
              {e.stack && (
                <details className="text-sm">
                  <summary className="cursor-pointer font-medium text-stone-700">Details for the developer</summary>
                  <pre className="mt-2 max-h-60 overflow-auto rounded-xl bg-stone-50 p-3 text-xs whitespace-pre-wrap break-words ring-1 ring-stone-200">{e.stack}</pre>
                </details>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" className={e.status === "solved" ? btnSecondary : btnPrimary} disabled={Boolean(busy)} onClick={() => send({ id: e.id, solved: e.status !== "solved" }, e.id)}>
                  {busy === e.id ? "Saving…" : e.status === "solved" ? "Open again" : "✓ Mark as solved"}
                </button>
                <CopyButton text={asText(e)} label="Copy" />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
