"use client";

import Link from "next/link";
import { useState } from "react";
import Pagination from "@/components/Pagination";
import useAnswer from "@/components/useAnswer";
import { card } from "@/components/ui";
import { FLAGS, pickRows } from "@/lib/dealsAttentionCore";

const TONE = { 1: "bg-red-100 text-red-800", 2: "bg-amber-100 text-amber-900", 3: "bg-stone-100 text-stone-700" };
const LEVEL = Object.fromEntries(FLAGS.map(([k, , s]) => [k, s]));
const LABEL = Object.fromEntries(FLAGS.map(([k, l]) => [k, l]));
const ago = (iso) => {
  if (!iso) return "never";
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`;
};

/**
 * Every shop in the Nearby Deals app with what needs attention, worst first. Tap a chip to see only that problem.
 * `first` is the page as the server made it (lib/dealsAttentionCore.js attentionView). When it holds all the shops that need something, the chips
 * and the search work on those; with very many shops, each chip, word and page is asked from the server.
 */
export default function AdminAttention({ first }) {
  const [only, setOnly] = useState("any");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const plain = only === "any" && !q.trim();
  const ask = !first.whole && !(plain && page === 1);
  const { data, loading, error, retry } = useAnswer(ask ? `/api/admin/deals/attention?${new URLSearchParams({ only, q: q.trim(), page: String(page), since: String(first.at) })}` : null, q.trim() ? 250 : 0);
  const view = first.whole ? { ...first, rows: pickRows(first.rows, { only, q }) } : ask ? data || (error ? { ...first, rows: [], pages: 1 } : first) : first;
  const { counts, any, total } = first;
  const show = (chip) => {
    setOnly(chip);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="group" aria-label="What to show">
        <button type="button" aria-pressed={only === "any"} onClick={() => show("any")} className={`rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${only === "any" ? "bg-ink text-white ring-ink" : "bg-white text-stone-700 ring-stone-300"}`} data-testid="att-any">
          All that need attention ({any})
        </button>
        {FLAGS.filter(([k]) => counts[k]).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={only === k} onClick={() => show(k)} className={`rounded-full px-3 py-1.5 text-sm font-medium ring-1 ${only === k ? "bg-ink text-white ring-ink" : "bg-white text-stone-700 ring-stone-300"}`} data-testid={`att-${k}`}>
            {label} ({counts[k]})
          </button>
        ))}
      </div>
      <input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setPage(1);
        }}
        placeholder="Search by shop or area"
        aria-label="Search shops"
        maxLength={80}
        className="w-full max-w-sm rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
      />
      {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">{error} <button type="button" onClick={retry} className="font-semibold underline">Try again</button></p>}
      <section className={`${card} !p-0 overflow-hidden transition-opacity ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
        {view.rows.length === 0 ? (
          <p className="p-5 text-sm text-muted" data-testid="att-empty">{loading ? "Loading…" : plain && !error ? "Nothing needs attention. 🎉" : "No shops match."}</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {view.rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-3" data-testid="att-row">
                <div className="min-w-0 flex-1 max-sm:basis-full">
                  <Link href={`/app/admin/shops/${r.id}?tab=lari`} className="font-semibold underline-offset-2 hover:underline">{r.name}</Link>
                  <p className="text-xs text-muted">{r.area || "no area"} · {r.live} live product{r.live === 1 ? "" : "s"}{r.lari ? ` · opened ${ago(r.lastSeenAt)} · ${r.hasApp ? "📲 has the app" : "app not installed yet"}` : ""}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {r.flags.map((k) => (
                    <span key={k} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${TONE[LEVEL[k]]}`}>{LABEL[k]}</span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {view.pages > 1 && <Pagination page={view.page} pages={view.pages} total={view.found} pageSize={view.per} sizes={false} noun="shops" onChange={setPage} />}
      <p className="text-xs text-muted">{total} shops in the app. Red: customers can’t see the shop or the vendor is stuck. Amber: soon. Grey: tidy up. “Pin looks far” only lists; it never changes anything.</p>
    </div>
  );
}
