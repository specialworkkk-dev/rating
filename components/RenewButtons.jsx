import { telHref, waHref } from "@/lib/phone";

/**
 * The two big buttons to renew: call, or WhatsApp with the words already typed. With no phone set by the admin yet,
 * just says who to contact. `t` is the owner's translations (tr(lang)).
 */
export default function RenewButtons({ phone, shopName, t }) {
  if (!phone) return <p className="rounded-2xl bg-stone-100 px-4 py-3 text-center text-base font-semibold text-stone-700">{t.peNoPhone}</p>;
  const message = t.peWaText.replace("{shop}", shopName || "");
  return (
    <div className="grid gap-2.5">
      <a
        href={telHref(phone)}
        className="flex flex-col items-center justify-center rounded-2xl bg-emerald-600 px-4 py-3.5 text-white shadow-lg shadow-emerald-600/30 active:scale-[0.98]"
      >
        <span className="text-lg font-extrabold">📞 {t.peCall}</span>
        <span className="text-sm font-semibold text-emerald-50 tabular-nums">{phone}</span>
      </a>
      <a
        href={waHref(phone, message)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center rounded-2xl bg-white px-4 py-3 text-lg font-extrabold text-emerald-700 ring-2 ring-emerald-600 active:scale-[0.98]"
      >
        💬 {t.peWa}
      </a>
    </div>
  );
}
