"use client";

import { useState } from "react";
import { btnSecondary } from "@/components/ui";

/** Shows whether the outside usage alert (a private Telegram chat) is connected, and lets the admin send a test message. */
export default function UsageAlertSetup({ status }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const ready = status.botReady && status.chatSet;
  async function test() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/services/test-alert", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Couldn’t send");
      setMsg(json.sent ? { ok: true, text: "Sent. Look at your Telegram chat." } : { ok: false, text: json.reason || "Not sent" });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={`rounded-xl p-4 text-sm ring-1 ${ready ? "bg-emerald-50 ring-emerald-200" : "bg-amber-50 ring-amber-200"}`} data-testid="usage-alert-setup">
      <h3 className="font-semibold">Usage alert on your phone</h3>
      <p className="mt-1 text-stone-700">
        {ready ? "Connected: you get a Telegram message when use passes 70% or 90% of the month’s allowance, or is on course to pass it." : "Not connected yet, so a warning only shows here when you open this page."}
        {status.lastAt ? ` Last message: ${new Date(status.lastAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}.` : ""}
      </p>
      {!ready && (
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-stone-700">
          {!status.botReady && <li>In Vercel → Settings → Environment Variables, <b>TELEGRAM_BOT_TOKEN</b> must be set (the same bot you use for the coin channel).</li>}
          {!status.chatSet && (
            <li>
              Open a chat with your bot in Telegram and send it any message. Then open <b>https://api.telegram.org/bot&lt;your token&gt;/getUpdates</b> and copy the number after <b>"chat":{"{"}"id":</b>. Add it in Vercel as <b>ADMIN_ALERT_CHAT_ID</b> (a private chat, never a public channel).
            </li>
          )}
          <li>In your outside scheduler (cron-job.org) add one job, every hour: <b>/api/cron/usage-alert</b> with the header <b>Authorization: Bearer &lt;CRON_SECRET&gt;</b>.</li>
        </ol>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={test} disabled={busy || !ready} className={`${btnSecondary} disabled:opacity-50`} data-testid="usage-alert-test">{busy ? "Sending…" : "Send a test message"}</button>
        {msg && <span role={msg.ok ? "status" : "alert"} className={`text-xs ${msg.ok ? "text-emerald-800" : "text-red-800"}`}>{msg.text}</span>}
      </div>
    </div>
  );
}
