"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnSecondary } from "@/components/ui";
import { addMonthToKey, fmtRs } from "@/lib/dealsBillingCore";
import { dueWhenBack } from "@/lib/feeCore";
import { dayText, feeMessage } from "@/lib/feeMessage";
import { VENDOR_LANGS, whatsappDigits, whatsappLink } from "@/lib/vendorMessage";

const rs = (n) => fmtRs(Math.round(n * 100));
const days = (n) => `${n} day${n === 1 ? "" : "s"}`;
const times = (n) => `${n} time${n === 1 ? "" : "s"}`;
const small = `${btnSecondary} !px-3 !py-1.5 !text-xs`;
const dark = "rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60";

/** What the fixed price comes to when the shop is (or was) stopped, in one or two plain sentences. */
function MoneyLine({ m, d }) {
  if (!m) return <p>No due date is set, so the app can’t work out an amount.</p>;
  if (m.state === "owes") return <p>Not paid since {dayText(d.due)}. The shop was shown for {days(m.days)} after that: it owes you <b data-testid="fee-owes">{rs(m.rupees)}</b>.</p>;
  if (m.state === "even") return <p>All paid days are used. Nobody owes anything.</p>;
  return (
    <>
      <p>
        Used {m.used} of {days(m.of)} of this month. {days(m.days)} not used, worth <b data-testid="fee-left">{rs(m.rupees)}</b>.
      </p>
      {!m.known && <p className="text-xs text-amber-800">The app has no record of a payment for these days. If they are free days (the first month), no money goes back.</p>}
    </>
  );
}

/**
 * The buttons for one shop on a fixed monthly price, used on Billing, Overdue and Payments: Mark paid, Stop showing / Show again with the amount,
 * and a WhatsApp message with the shop's results. `d` is one entry of feeDesk (lib/feeDesk.js).
 */
export default function FeeActions({ d, canMark = false, canStop = false }) {
  const router = useRouter();
  const [open, setOpen] = useState(null); // "paid" | "stop" | "show" | "settle" | "unsettle" | "wa"
  const [now, setNow] = useState(null); // the amounts as they are at this moment, read when a box is opened
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const n = d.numbers;
  const late = Boolean(d.due && d.due < d.today);
  const settled = d.money?.settled;

  async function call(url, body, done) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ due: d.due, fee: d.fee, ...body }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t save");
      setMsg({ ok: true, text: done(json) });
      setOpen(null);
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }
  const act = (action, done) => call(`/api/admin/deals/shops/${d.shopId}/stop`, { action }, done);

  async function look(what) {
    setOpen(what);
    setNow(null);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/deals/shops/${d.shopId}/stop`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t read the amount");
      if (json.due !== d.due || json.fee !== d.fee || Boolean(json.stopped) !== Boolean(d.stopped)) throw new Error("This shop has just changed. Refresh the page.");
      setNow(json);
    } catch (e) {
      setOpen(null);
      setMsg({ ok: false, text: e.message });
    }
  }

  const Yes = ({ onClick, children, tone = "bg-ink" }) => (
    <span className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={onClick} className={`rounded-lg px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60 ${tone}`}>{busy ? "…" : children}</button>
      <button type="button" disabled={busy} onClick={() => setOpen(null)} className={small}>Cancel</button>
    </span>
  );
  const box = "space-y-2 rounded-xl bg-stone-50 p-3 text-sm ring-1 ring-stone-200";
  const phone = [d.phone, d.phone2].find((p) => whatsappDigits(p)) || "";
  const back = d.stopped ? dueWhenBack({ status: "paused", pausedAt: `${d.stopped}T12:00:00+05:30`, dealsDue: d.due, dealsStop: { settled } }, d.today) : null;

  return (
    <div className="w-full space-y-2" data-testid="fee-actions">
      {d.stopped && (
        <p className="text-sm font-medium text-stone-800" data-testid="fee-stopped">
          🚫 Not shown to customers. Last day shown: {dayText(d.stopped)}.
          {settled === "paid" && " The used days are paid."}
          {settled === "returned" && " The left-over money was returned."}
          {!settled && d.money?.state === "owes" && ` Owes ${rs(d.money.rupees)} for ${days(d.money.days)}.`}
          {!settled && d.money?.state === "left" && ` ${days(d.money.days)} not used (${rs(d.money.rupees)}).`}
        </p>
      )}
      {n && (
        <p className="text-xs text-muted" data-testid="fee-results">
          Last 30 days: opened {times(n.open)} · directions {times(n.directions)} · called {times(n.call)}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {canMark && !d.stopped && d.due && <button type="button" onClick={() => setOpen("paid")} className={dark}>Mark paid</button>}
        {canStop && (d.stopped ? <button type="button" onClick={() => look("show")} className={dark}>Show again</button> : <button type="button" onClick={() => look("stop")} className={small}>Stop showing</button>)}
        {canStop && d.stopped && !settled && d.money?.rupees > 0 && <button type="button" onClick={() => look("settle")} className={small}>{d.money.state === "owes" ? `They paid ${rs(d.money.rupees)}` : "Money returned"}</button>}
        {canStop && d.stopped && settled && <button type="button" onClick={() => setOpen("unsettle")} className={small}>{settled === "paid" ? "Not paid after all" : "Money not returned"}</button>}
        <button type="button" onClick={() => setOpen(open === "wa" ? null : "wa")} className={small} aria-expanded={open === "wa"}>💬 WhatsApp</button>
      </div>

      {open === "wa" && (
        <div className={box}>
          <p className="text-xs text-muted">{phone ? `Opens WhatsApp to ${phone} with the message typed. You press send.` : "No mobile number is saved for this shop. WhatsApp will ask who to send it to."}</p>
          <p className="flex flex-wrap gap-2">
            {VENDOR_LANGS.map((l) => (
              <a
                key={l.id}
                href={whatsappLink(phone, feeMessage({ lang: l.id, name: d.name, fee: d.fee, due: d.due, late, numbers: n, stopped: d.stopped, owes: !settled && d.money?.state === "owes" ? d.money.rupees : 0 }))}
                target="_blank"
                rel="noopener noreferrer"
                className={small}
              >
                {l.label}
              </a>
            ))}
          </p>
        </div>
      )}
      {open === "paid" && (
        <div className={box}>
          <p>{d.name} paid {rs(d.fee)}? The next payment will be due on <b>{dayText(addMonthToKey(late ? d.today : d.due))}</b>.</p>
          <Yes tone="bg-emerald-700" onClick={() => call(`/api/admin/deals/shops/${d.shopId}/fee/paid`, {}, (j) => `Marked paid. Next payment due ${dayText(j.due)}.`)}>Yes, paid</Yes>
        </div>
      )}
      {["stop", "show", "settle"].includes(open) && !now && <p className="text-sm text-muted">Working out the amount…</p>}
      {open === "stop" && now && (
        <div className={box} data-testid="stop-box">
          <p className="font-semibold">Stop showing {d.name} from now?</p>
          <MoneyLine m={now.money} d={d} />
          {now.boosts > 0 && <p>It also has {now.boosts} paid boost{now.boosts === 1 ? "" : "s"} still to run, with <b>{rs(now.boostLeft)}</b> left. Settle that in Deals → Boost.</p>}
          <p className="text-xs text-muted">Customers no longer see the shop, its products or its rating page. Nothing is deleted. You can show it again at any time{now.money?.state === "left" ? "; its unused days are then added back" : ""}.</p>
          <Yes tone="bg-red-700" onClick={() => act("stop", () => "Stopped. Customers don’t see this shop now.")}>Yes, stop showing</Yes>
        </div>
      )}
      {open === "show" && now && (
        <div className={box} data-testid="show-box">
          <p className="font-semibold">Show {d.name} to customers again?</p>
          {back && settled && <p>Its money is settled, so a new month starts today: <b>{rs(d.fee)}</b> is due today. Press “Mark paid” when they pay.</p>}
          {back && !settled && now.money?.state === "left" && <p>Its {days(now.money.days)} not used are added back. Next payment due <b data-testid="back-due">{dayText(back)}</b>.</p>}
          {back && !settled && now.money?.state === "owes" && <p>It still owes {rs(now.money.rupees)} for {days(now.money.days)}. Days it was hidden are not counted: the due date becomes <b data-testid="back-due">{dayText(back)}</b>. Press “Mark paid” when they pay.</p>}
          {back && !settled && now.money?.state === "even" && <p>Next payment due <b data-testid="back-due">{dayText(back)}</b>.</p>}
          <Yes tone="bg-emerald-700" onClick={() => act("show", (j) => `Shown again.${j.due ? ` Payment due ${dayText(j.due)}.` : ""}`)}>Yes, show again</Yes>
        </div>
      )}
      {open === "settle" && now && (
        <div className={box}>
          {now.money?.state === "owes" ? <p>The shop paid you <b>{rs(now.money.rupees)}</b> for the {days(now.money.days)} it was shown?</p> : <p>You gave <b>{rs(now.money?.rupees || 0)}</b> back to the shop? Its unused days are then <b>not</b> added if it comes back.</p>}
          {now.money?.state === "left" && !now.money.known && <p className="text-xs text-amber-800">The app has no record of a payment for these days. Free days have no money to return.</p>}
          <Yes tone="bg-emerald-700" onClick={() => act("settle", () => "Saved.")}>Yes</Yes>
        </div>
      )}
      {open === "unsettle" && (
        <div className={box}>
          <p>Take that back? The entry is removed from the Payments list.</p>
          <Yes onClick={() => act("unsettle", () => "Taken back.")}>Yes, take it back</Yes>
        </div>
      )}
      {msg && <p role={msg.ok ? "status" : "alert"} className={`rounded-lg px-3 py-2 text-xs ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{msg.text}</p>}
    </div>
  );
}
