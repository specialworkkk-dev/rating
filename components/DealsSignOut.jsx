"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function DealsSignOut({ slug, label, className = "rounded-full bg-stone-100 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-200 disabled:opacity-60" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function out() {
    setBusy(true);
    await fetch("/api/deals-access/logout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug }) }).catch(() => {});
    router.refresh();
    setBusy(false);
  }
  return (
    <button type="button" onClick={out} disabled={busy} className={className}>
      {label}
    </button>
  );
}
