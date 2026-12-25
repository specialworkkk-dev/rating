import Link from "next/link";
import TrendChart, { dayLabel, niceMax } from "@/components/TrendChart";
import { bestDay, smooth, smoothSpan, trendOf } from "@/lib/trendingCore";

const inr = (n) => (n == null ? "" : `₹${Number(n).toLocaleString("en-IN")}`);
const perDay = (v) => (Math.round(v * 10) / 10).toString();
const TREND = {
  up: ["↗ Going up", "bg-emerald-50 text-emerald-800"],
  down: ["↘ Going down", "bg-red-50 text-red-800"],
  flat: ["→ Steady", "bg-stone-100 text-stone-700"],
  none: ["No activity yet", "bg-stone-100 text-stone-700"],
};

/** One product: photo and name, the plain numbers, then its own graph. */
function Card({ p, keys, top, color, days }) {
  const trend = TREND[trendOf(p.series)];
  const best = bestDay(p.series, keys);
  const line = smooth(p.series, smoothSpan(days));
  return (
    <li className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200" data-testid="trend-row">
      <div className="flex gap-3">
        <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-stone-100">
          {p.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" />
          ) : (
            <span className="text-3xl" aria-hidden="true">{p.removed ? "🗑️" : p.hidden ? "🙈" : "🏷️"}</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <b className="min-w-0 text-base leading-snug break-words">{p.name}</b>
            {p.removed && <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-semibold text-stone-700">Removed</span>}
            {p.hidden && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">Hidden by admin</span>}
            {!p.removed && p.ended && <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-semibold text-stone-700">Ended</span>}
          </p>
          <p className="text-xs text-muted">
            <Link href={`/app/admin/shops/${p.shopId}`} className="underline">{p.shopName}</Link>
            {p.area ? ` · ${p.area}` : ""}
            {p.newPrice != null ? ` · ${inr(p.newPrice)}` : ""}
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${trend[1]}`}>{trend[0]}</span>
            <a href={`/api/admin/deals/trending/export?kind=product&id=${p.id}&days=${days}`} download className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50" data-testid="trend-download-product" aria-label={`Download ${p.name} as a spreadsheet`}>⬇ CSV</a>
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        {[
          ["❤️ Likes", p.likes, p.unlikes ? `${p.unlikes} taken back` : null],
          ["↗️ Shares", p.shares, null],
          ["Per day", perDay(p.perDay), `${p.liveDays} day${p.liveDays === 1 ? "" : "s"} listed`],
        ].map(([k, v, note]) => (
          <div key={k} className="rounded-xl bg-stone-50 px-2 py-2 ring-1 ring-stone-200">
            <dt className="text-[11px] font-medium text-stone-600">{k}</dt>
            <dd className="text-xl leading-tight font-extrabold tabular-nums">{v}</dd>
            {note && <dd className="text-[10px] text-muted">{note}</dd>}
          </div>
        ))}
      </dl>
      <div>
        <TrendChart keys={keys} values={line} top={top} color={color} label={`${p.name}: likes and shares per day, last ${days} days`} />
        <p className="text-[11px] text-muted">{best ? `Busiest day: ${dayLabel(best.day)} (${best.value})` : "No likes or shares in this period."}</p>
      </div>
    </li>
  );
}

function Group({ id, title, hint, items, keys, days, color }) {
  const span = smoothSpan(days);
  // Every product in a group is drawn on the same scale, so a taller line really does mean more.
  const top = niceMax(Math.max(0, ...items.flatMap((p) => smooth(p.series, span))));
  return (
    <section className="space-y-3 rounded-3xl bg-stone-50 p-4 ring-1 ring-stone-200" data-testid={`trend-${id}`} aria-label={title}>
      <div>
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      {items.length === 0 ? (
        <p className="rounded-2xl bg-white px-4 py-5 text-center text-sm text-muted">Not enough products to fill this group yet.</p>
      ) : (
        <>
          <p className="text-xs text-muted">
            Each graph shows likes + shares given per day{span > 1 ? ` (${span}-day average)` : ""}. In this group they all use the same scale, from 0 to {top}.
          </p>
          <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {items.map((p) => (
              <Card key={p.id} p={p} keys={keys} top={top} color={color} days={days} />
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

/** Most, medium and least trending products: one card each, with its own simple graph. */
export default function TrendingBoard({ report }) {
  const { groups, keys, days } = report;
  return (
    <div className="space-y-4">
      <Group id="top" title="🔥 Most trending" hint="Highest likes + shares per day listed. Best first." items={groups.top} keys={keys} days={days} color="#15803d" />
      <Group id="mid" title="📊 Medium" hint="The products in the middle of the ranking." items={groups.mid} keys={keys} days={days} color="#2563eb" />
      <Group id="low" title="🧊 Least trending" hint="Lowest likes + shares per day listed. Weakest first." items={groups.low} keys={keys} days={days} color="#b45309" />
    </div>
  );
}
