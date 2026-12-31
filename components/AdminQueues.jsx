"use client";

import { useEffect, useState } from "react";
import { btnSecondary, card, fmtDateTime } from "./ui";
import { fmtNum } from "@/lib/format";

const SLOT = { morning: "🥬 Morning", breakfast: "🍲 Breakfast", lunch: "🍲 Lunch", dinner: "🍲 Dinner" };

function Fact({ label, value, hint, bad = false }) {
  return (
    <div className="min-w-0 rounded-xl bg-stone-50 p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`mt-0.5 text-lg font-bold tabular-nums ${bad ? "text-red-700" : ""}`}>{value}</dd>
      {hint && <dd className="text-xs text-muted">{hint}</dd>}
    </div>
  );
}

function Queue({ id, title, text, on, busy, blocked, onChange, children }) {
  return (
    <section className={`${card} space-y-4`} data-testid={`queue-${id}`}>
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{title}</h2>
          <p className="mt-0.5 text-sm text-muted">{text}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={title}
          disabled={busy || (!on && blocked)}
          onClick={() => onChange(id, !on)}
          className={`nb-hit relative mt-1 h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${on ? "bg-emerald-600" : "bg-stone-300"}`}
        >
          <span className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-5" : ""}`} aria-hidden="true" />
        </button>
      </div>
      {children}
    </section>
  );
}

/** The admin's queues: three switches, and what is waiting now (asked again every 10 seconds while the page is on the screen). */
export default function AdminQueues({ initial }) {
  const [q, setQ] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    const t = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/admin/queues");
        if (res.ok) setQ(await res.json());
      } catch {}
    }, 10_000);
    return () => clearInterval(t);
  }, []);

  async function put(body) {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/admin/queues", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setQ(json);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }
  const change = (queue, on) => put({ queue, on });

  const anyOn = q.on.push || q.on.taps || q.on.visits;
  const late = !q.tick || new Date(q.at) - new Date(q.tick) > 5 * 60_000;
  const c = q.counts;
  const aside = c?.aside || [];

  return (
    <div className="space-y-4">
      {err && <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">{err}</p>}

      <section className={`${card} space-y-2 text-sm`} aria-label="What the queues need">
        <p data-testid="queue-redis">
          {q.redis.ok ? <><b className="text-emerald-800">✓ Redis is connected</b> <span className="text-muted">(answers in {q.redis.ms} ms)</span></> : q.redis.reason === "keys" ? <><b>Redis is not set up.</b> Add <code>UPSTASH_REDIS_REST_URL</code> and <code>UPSTASH_REDIS_REST_TOKEN</code> in Vercel, then deploy again. Needed for the last two queues only.</> : <><b className="text-red-700">⚠ Redis doesn’t answer.</b> Counts are saved directly, nothing is lost. <span className="text-muted">({q.redis.reason})</span></>}
        </p>
        <p data-testid="queue-tick">
          {!late ? <><b className="text-emerald-800">✓ The every-minute job is running</b> <span className="text-muted">(last {fmtDateTime(q.tick)})</span></> : <><b className={anyOn ? "text-red-700" : ""}>{anyOn ? "⚠ " : ""}{q.tick ? `The every-minute job last ran ${fmtDateTime(q.tick)}.` : "The every-minute job has never run."}</b> Add it to your scheduler: every minute, <code className="break-all">/api/cron/queue</code>, with the same Authorization header as your other jobs.</>}
        </p>
      </section>

      <Queue id="push" title="🔔 Notifications in groups" text="Phones are sent to in groups of about 2,000, by up to 20 workers at the same time. A group that fails is tried again. Doesn’t need Redis." on={q.on.push} busy={busy} blocked={false} onChange={change}>
        {!q.pushKeys && <p className="text-sm text-red-700">⚠ The notification keys are not set, so nothing can be sent.</p>}
        {q.push.length > 0 ? (
          <ul className="divide-y divide-stone-100 text-sm" data-testid="queue-push-today">
            {q.push.map((s) => (
              <li key={s.slot} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2">
                <b className="w-28">{SLOT[s.slot] || s.slot}</b>
                <span>{fmtNum(s.groups - s.open)} of {fmtNum(s.groups)} groups done</span>
                <span className="text-muted">{fmtNum(s.sent)} sent{s.working ? ` · ${s.working} being sent now` : ""}</span>
                {s.failed > 0 && <span className="text-red-700">{fmtNum(s.failed)} phones not reached</span>}
              </li>
            ))}
          </ul>
        ) : (
          q.on.push && <p className="text-sm text-muted">Nothing sent in groups today yet. It starts with the next time of day.</p>
        )}
      </Queue>

      <Queue id="taps" title="👆 Taps, likes and banner counts" text="They wait up to a minute and are saved many together. The numbers owners and you see are up to a minute later. The daily limits and the once-a-day rule stay the same." on={q.on.taps} busy={busy} blocked={!q.redis.ok} onChange={change}>
        {(q.on.taps || c?.waiting > 0 || aside.length > 0) && (
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Fact label="Waiting now" value={c ? fmtNum(c.waiting + c.busy) : "?"} hint="messages from phones" bad={c?.waiting > 50_000} />
            <Fact label="Last saved" value={q.save ? fmtNum(q.save.saved) : "–"} hint={q.save ? `${fmtDateTime(q.save.at)}, in ${(q.save.ms / 1000).toFixed(1)} s` : "nothing yet"} />
            <Fact label="Could not be saved" value={fmtNum(aside.reduce((n, a) => n + a.n, 0))} hint={aside.length ? "kept, see below" : "all fine"} bad={aside.length > 0} />
          </dl>
        )}
        {aside.length > 0 && (
          <div className="space-y-2 rounded-xl bg-red-50 p-3 text-sm text-red-900 ring-1 ring-red-200">
            <p>These could not be saved after 5 tries: <span className="break-words">{aside[0].reason}</span>. After the cause is fixed, try them again.</p>
            <button type="button" className={btnSecondary} disabled={busy} onClick={() => put({ retry: true })}>Try again</button>
          </div>
        )}
      </Queue>

      <Queue id="visits" title="📱 Customers per day" text="Redis counts the phones that open the app, instead of one database record per phone. The daily number can be about 1% off." on={q.on.visits} busy={busy} blocked={!q.redis.ok} onChange={change}>
        {q.on.visits && c && (
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Fact label="Counted in Redis today" value={fmtNum(c.visitsToday)} hint="phones since it was switched on" />
          </dl>
        )}
      </Queue>
    </div>
  );
}
