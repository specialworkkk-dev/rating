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

const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const stateOf = (p) => (p.removed ? "removed" : p.hidden ? "hidden" : p.ended ? "ended" : null);

/** One product, all shops that sell it together: photo and name, the plain numbers, its own graph, then who sells it and how they wrote it. */
function Card({ p, keys, top, color, days, exportQuery, oneArea }) {
  const trend = TREND[trendOf(p.series)];
  const best = bestDay(p.series, keys);
  const line = smooth(p.series, smoothSpan(days));
  const state = p.live ? null : ["Not listed now", "bg-stone-300 text-stone-900"]; // (on the picture, so every card is the same height)
  const other = p.names.filter((x) => x.name.toLowerCase() !== p.name.toLowerCase());
  const where = p.where.filter((w) => w.net > 0).slice(0, 3);
  return (
    <li className="space-y-3 rounded-2xl bg-white p-4 ring-1 ring-stone-200" data-testid="trend-row">
      <div className="flex gap-3">
        <div className="relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-stone-100">
          {p.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.imageUrl} alt={p.name} className="h-full w-full object-cover" />
          ) : (
            <span className="text-3xl" aria-hidden="true">🏷️</span>
          )}
          {state && <span className={`absolute inset-x-0 bottom-0 py-0.5 text-center text-[10px] font-bold ${state[1]}`}>{state[0]}</span>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <b className="min-w-0 text-base leading-snug break-words">{p.name}</b>
          </p>
          <p className="text-xs text-muted">
            {count(p.shops, "shop")}
            {p.listings > p.shops ? ` · ${count(p.listings, "listing")}` : ""}
            {p.prices ? ` · ${p.prices[0] === p.prices[1] ? inr(p.prices[0]) : `${inr(p.prices[0])} to ${inr(p.prices[1])}`}` : ""}
          </p>
          <p className="mt-1.5 flex flex-wrap items-center gap-2">
            <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold ${trend[1]}`}>{trend[0]}</span>
            <a href={`/api/admin/deals/trending/export?${exportQuery}&kind=product&key=${encodeURIComponent(p.id)}`} download className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 ring-1 ring-stone-300 hover:bg-stone-50" data-testid="trend-download-product" aria-label={`Download ${p.name} as a spreadsheet`}>⬇ CSV</a>
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-center">
        {[
          ["❤️ Likes", p.likes, p.unlikes ? `${p.unlikes} taken back` : null],
          ["↗️ Shares", p.shares, null],
          ["📍 Map taps", p.directions, null],
          ["Points per day", perDay(p.perDay), `${p.liveDays} day${p.liveDays === 1 ? "" : "s"} listed`],
        ].map(([k, v, note]) => (
          <div key={k} className="rounded-xl bg-stone-50 px-2 py-2 ring-1 ring-stone-200">
            <dt className="text-[11px] font-medium text-stone-600">{k}</dt>
            <dd className="text-xl leading-tight font-extrabold tabular-nums">{v}</dd>
            {note && <dd className="text-[10px] text-muted">{note}</dd>}
          </div>
        ))}
      </dl>
      <div>
        <TrendChart keys={keys} values={line} top={top} color={color} label={`${p.name}: points per day, last ${days} days`} />
        <p className="text-[11px] text-muted">{best ? `Busiest day: ${dayLabel(best.day)} (${best.value} points)` : "No likes, shares or map taps in this period."}</p>
      </div>
      <div className="space-y-1 text-xs text-stone-700">
        {!oneArea && where.length > 0 && <p data-testid="trend-where">🏘️ Most in: {where.map((w, i) => <span key={w.key}>{i > 0 && ", "}<b>{w.label}</b> ({w.net})</span>)}</p>}
        {other.length > 0 && <p className="break-words" data-testid="trend-names">Also written as: {other.slice(0, 5).map((x) => x.name).join(", ")}{other.length > 5 ? " …" : ""}</p>}
        <details>
          <summary className="cursor-pointer underline">Shops that sell it</summary>
          <ul className="mt-1 divide-y divide-stone-100">
            {p.items.map((x) => (
              <li key={x.id} className="flex flex-wrap gap-x-2 py-1.5">
                {x.shopGone ? <span>{x.shopName}</span> : <Link href={`/app/admin/shops/${x.shopId}`} className="font-medium underline">{x.shopName}</Link>}
                <span className="min-w-0 text-muted break-words">{x.name}{x.region.label ? ` · ${x.region.label}` : ""}{stateOf(x) ? ` · ${stateOf(x)}` : ""}</span>
                <span className="ml-auto tabular-nums">❤️ {x.likes} ↗️ {x.shares} 📍 {x.directions}</span>
              </li>
            ))}
          </ul>
          {p.listings > p.items.length && <p className="pt-1 text-muted">and {p.listings - p.items.length} more, in the CSV.</p>}
        </details>
      </div>
    </li>
  );
}

function Group({ id, title, hint, items, keys, days, color, ...more }) {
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
            Each graph shows points per day{span > 1 ? ` (${span}-day average)` : ""}. In this group they all use the same scale, from 0 to {top}.
          </p>
          <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {items.map((p) => (
              <Card key={p.id} p={p} keys={keys} top={top} color={color} days={days} {...more} />
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

/** Most, medium and least trending products: one card each, with its own simple graph. */
export default function TrendingBoard({ report, exportQuery }) {
  const { groups, keys, days } = report;
  const more = { exportQuery, oneArea: Boolean(report.area) };
  return (
    <div className="space-y-4">
      <Group id="top" title="🔥 Most trending" hint="Most points per day. Best first." items={groups.top} keys={keys} days={days} color="#15803d" {...more} />
      <Group id="mid" title="📊 Medium" hint="The products in the middle of the ranking." items={groups.mid} keys={keys} days={days} color="#2563eb" {...more} />
      <Group id="low" title="🧊 Least trending" hint="Fewest points per day. Weakest first." items={groups.low} keys={keys} days={days} color="#b45309" {...more} />
    </div>
  );
}
