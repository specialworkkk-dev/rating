"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnPrimary } from "@/components/ui";
import { fileSize } from "@/lib/backup";

/** Makes an automatic backup at this moment, for example to see that it is set up right. */
export default function BackupNow() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  async function run() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/backup/stored", { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "The backup didn’t finish. Try again.");
      setMsg({ ok: !json.warning, text: json.warning || `Done. ${json.shops} shop${json.shops === 1 ? "" : "s"}, ${fileSize(json.size)}.` });
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
      router.refresh();
    }
  }
  return (
    <span className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy} onClick={run} className={btnPrimary}>{busy ? "Making the backup…" : "Back up now"}</button>
      {msg && <span role={msg.ok ? "status" : "alert"} className={`text-xs ${msg.ok ? "text-emerald-800" : "text-red-800"}`}>{msg.text}</span>}
    </span>
  );
}
