"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import UrlInput from "./UrlInput";
import { withHttps } from "@/lib/urlInput";
import { btnPrimary, btnSecondary, fmtDateTime, smallInputClass } from "./ui";

const KINDS = [
  { id: "news", label: "News" },
  { id: "event", label: "Event" },
  { id: "banner", label: "Banner" },
];
const KIND_HELP = {
  news: "A card in the Updates list.",
  event: "A card with a live countdown. It disappears 3 hours after it starts.",
  banner: "One line across the top of the page. A new banner replaces the old one.",
};

/** Admin → Coin: write updates for the coin page, and hide, pin or delete them. */
export default function CoinPostsManager({ posts }) {
  const router = useRouter();
  const [kind, setKind] = useState("news");
  const [f, setF] = useState({ title: "", text: "", link: "", imageUrl: "", startsAt: "", pinned: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  async function add(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setSaved(false);
    const body = { kind, title: f.title, link: f.link ? withHttps(f.link) : "", pinned: f.pinned };
    if (kind !== "banner") {
      body.text = f.text;
      body.imageUrl = f.imageUrl ? withHttps(f.imageUrl) : "";
    }
    if (kind === "event") body.startsAt = f.startsAt ? new Date(f.startsAt).toISOString() : "";
    const res = await fetch("/api/admin/coin/posts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const json = await res?.json().catch(() => ({}));
    setBusy(false);
    if (!res?.ok) return setError(json?.error || "Couldn’t post");
    setSaved(true);
    setF({ title: "", text: "", link: "", imageUrl: "", startsAt: "", pinned: false });
    router.refresh();
  }

  async function change(id, patch) {
    setError("");
    const res = await fetch(`/api/admin/coin/posts/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) }).catch(() => null);
    if (!res?.ok) return setError("Couldn’t change that post. Check your internet or log in again.");
    router.refresh();
  }
  async function remove(id) {
    if (!window.confirm("Delete this post for good?")) return;
    setError("");
    const res = await fetch(`/api/admin/coin/posts/${id}`, { method: "DELETE" }).catch(() => null);
    if (!res?.ok) return setError("Couldn’t delete that post. Check your internet or log in again.");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <form onSubmit={add} className="space-y-3">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Type of post">
          {KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={kind === k.id}
              onClick={() => setKind(k.id)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold ${kind === k.id ? "bg-ink text-white" : "bg-stone-100 text-ink"}`}
            >
              {k.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">{KIND_HELP[kind]}</p>

        <label className="block">
          <span className="text-xs font-medium">{kind === "banner" ? "Banner line" : "Title"}</span>
          <input className={`${smallInputClass} mt-1`} value={f.title} onChange={set("title")} maxLength={kind === "banner" ? 100 : 80} required />
        </label>
        {kind !== "banner" && (
          <label className="block">
            <span className="text-xs font-medium">Details (optional)</span>
            <textarea className={`${smallInputClass} mt-1`} rows={3} value={f.text} onChange={set("text")} maxLength={300} />
          </label>
        )}
        {kind === "event" && (
          <label className="block">
            <span className="text-xs font-medium">Starts (your phone’s time)</span>
            <input type="datetime-local" className={`${smallInputClass} mt-1`} value={f.startsAt} onChange={set("startsAt")} required />
          </label>
        )}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-xs font-medium">Link (optional)</span>
            <UrlInput value={f.link} onChange={(v) => setF((p) => ({ ...p, link: v }))} placeholder="t.me/your_group" label="Link" />
          </label>
          {kind !== "banner" && (
            <label className="block">
              <span className="text-xs font-medium">Picture address (optional)</span>
              <UrlInput value={f.imageUrl} onChange={(v) => setF((p) => ({ ...p, imageUrl: v }))} placeholder="site.com/picture.png" label="Picture address" />
            </label>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.pinned} onChange={set("pinned")} /> Pin to the top
        </label>
        <p className="text-xs text-muted">Plain words only. Don’t promise any price, profit or return.</p>
        {error && <p className="text-sm text-red-700">{error}</p>}
        {saved && !error && <p className="text-sm text-emerald-700">Posted. It shows on the coin page within a minute.</p>}
        <button type="submit" className={btnPrimary} disabled={busy}>
          {busy ? "Posting…" : "Post"}
        </button>
      </form>

      <div>
        <h3 className="mb-2 text-sm font-semibold">Your posts</h3>
        {error && <p className="mb-2 text-sm text-red-700">{error}</p>}
        {posts.length === 0 ? (
          <p className="text-sm text-muted">Nothing yet.</p>
        ) : (
          <ul className="space-y-2">
            {posts.map((p) => (
              <li key={p.id} className={`rounded-xl bg-stone-50 p-3 ${p.hidden ? "opacity-60" : ""}`}>
                <div className="flex flex-wrap items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted">
                      {p.kind.toUpperCase()}
                      {p.pinned ? " · pinned" : ""}
                      {p.hidden ? " · hidden" : ""}
                      {p.kind === "event" && p.startsAt ? ` · starts ${fmtDateTime(p.startsAt)}` : ""} · posted {fmtDateTime(p.createdAt)}
                    </p>
                    <p className="break-words font-medium">{p.title}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className={btnSecondary} onClick={() => change(p.id, { hidden: !p.hidden })}>
                      {p.hidden ? "Show" : "Hide"}
                    </button>
                    {p.kind !== "banner" && (
                      <button type="button" className={btnSecondary} onClick={() => change(p.id, { pinned: !p.pinned })}>
                        {p.pinned ? "Unpin" : "Pin"}
                      </button>
                    )}
                    <button type="button" className={btnSecondary} onClick={() => remove(p.id)}>
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
