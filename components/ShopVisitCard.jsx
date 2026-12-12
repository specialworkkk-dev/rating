import { telHref } from "@/lib/phone";

// "Come and visit us" buttons on the page a poster's QR opens: directions on Google
// Maps and a call button. Each shows only when the shop has the details for it.
export default function ShopVisitCard({ shopName, mapsUrl, phone }) {
  if (!mapsUrl && !phone) return null;
  return (
    <section className="mt-6 space-y-2" aria-label="Visit us">
      {mapsUrl && (
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-ink px-6 py-3.5 font-semibold text-white"
        >
          📍 Directions to {shopName}
        </a>
      )}
      {phone && (
        <a href={telHref(phone)} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-6 py-3.5 font-semibold text-white">
          📞 Call shop
        </a>
      )}
    </section>
  );
}
