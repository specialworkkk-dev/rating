import Link from "next/link";
import { fmtKm } from "@/lib/dealsCore";

const inr = (n) => (n == null ? "" : `₹${Number(n).toLocaleString("en-IN")}`);
const endFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** One product: photo, prices, % off and the last day. */
export function Product({ d, size = "md" }) {
  return (
    <div className="min-w-0">
      <div className={`relative overflow-hidden rounded-2xl bg-stone-100 ${size === "sm" ? "aspect-square" : "aspect-[4/3]"}`}>
        {d.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={d.imageUrl} alt={d.name} loading="lazy" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center text-4xl" aria-hidden="true">🏷️</div>
        )}
        {d.percent != null && <span className="absolute top-2 left-2 rounded-full bg-red-600 px-2.5 py-1 text-xs font-extrabold text-white shadow">{d.percent}% OFF</span>}
      </div>
      <p className="mt-1.5 truncate text-sm font-semibold">{d.name}</p>
      <p className="text-sm">
        {d.newPrice != null && <b>{inr(d.newPrice)}</b>} {d.oldPrice != null && <s className="text-stone-500">{inr(d.oldPrice)}</s>}
      </p>
      <p className="text-xs text-stone-500">Till {endFmt.format(new Date(d.endsAt))}</p>
    </div>
  );
}

/** A shop in the list: name, area, distance and a strip of its products. */
export function ShopCard({ s }) {
  return (
    <Link href={`/nearby/shop/${s.slug}`} className="block rounded-3xl bg-white p-4 shadow-sm ring-1 ring-stone-200 active:scale-[0.99]">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-bold">{s.name}</h2>
          <p className="truncate text-sm text-stone-600">📍 {s.area}</p>
        </div>
        <div className="shrink-0 text-right">
          {s.distanceKm != null && <p className="text-base font-bold text-sky-700">{fmtKm(s.distanceKm)}</p>}
          {s.bestPercent != null && <p className="text-xs font-semibold text-red-600">up to {s.bestPercent}% off</p>}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {s.deals.slice(0, 3).map((d) => (
          <Product key={d.id} d={d} size="sm" />
        ))}
      </div>
      {s.deals.length > 3 && <p className="mt-2 text-sm font-semibold text-sky-700">+ {s.deals.length - 3} more ›</p>}
    </Link>
  );
}
