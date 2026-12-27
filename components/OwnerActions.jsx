import Link from "next/link";
import LangSwitch from "./LangSwitch";
import Speak from "./Speak";
import { tr } from "@/lib/ownerLang";

const tone = {
  amber: "bg-amber-50 ring-amber-200 text-amber-950",
  emerald: "bg-emerald-50 ring-emerald-200 text-emerald-950",
  sky: "bg-sky-50 ring-sky-200 text-sky-950",
  rose: "bg-rose-50 ring-rose-200 text-rose-950",
  violet: "bg-violet-50 ring-violet-200 text-violet-950",
  stone: "bg-stone-100 ring-stone-300 text-stone-900",
};

/**
 * The owner's home: big picture buttons, one thing each, with the words in their
 * language and a 🔊 button that reads them out. Only what the shop has is shown.
 */
export default function OwnerActions({ lang, offers, shopPage, wheel, deals, boost = false, unread, nextStep }) {
  const t = tr(lang);
  const tiles = [
    offers && { href: "/app/dashboard/offers", icon: "🎁", label: t.tSend, tone: "amber" },
    { href: "/app/dashboard/ratings", icon: "⭐", label: t.tRatings, tone: "emerald" },
    { href: "/app/dashboard/feedback", icon: "💬", label: t.tMessages, tone: "sky", badge: unread },
    offers && { href: "/app/dashboard/offers?tab=people", icon: "👥", label: t.tPeople, tone: "violet" },
    shopPage && { href: "/app/dashboard/shop", icon: "🏪", label: t.tShop, tone: "rose" },
    wheel && { href: "/app/dashboard/offers?tab=prizes", icon: "🎡", label: t.tPrize, tone: "amber" },
    deals && { href: "/app/dashboard/deals", icon: "🏷️", label: t.tDeals, tone: "rose" },
    boost && { href: "/app/dashboard/boost", icon: "🚀", label: t.tBoost, tone: "sky" },
    { href: "/app/dashboard/posters", icon: "🖼", label: t.tPoster, tone: "violet" },
    { href: "#qr", icon: "📱", label: t.tQr, tone: "stone" },
  ].filter(Boolean);
  const spoken = `${t.whatToDo} ${tiles.map((x) => x.label).join(". ")}.`;
  const next = nextStep === "qr" ? { href: "#qr", icon: "📱", label: t.nQr } : nextStep === "offer" ? { href: "/app/dashboard/offers", icon: "🎁", label: t.nOffer } : null;

  return (
    <section aria-label={t.whatToDo} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t.whatToDo}</h2>
        <Speak text={spoken} lang={lang} label={t.listen} />
      </div>

      {next && (
        <Link href={next.href} className="flex items-center gap-4 rounded-3xl bg-ink p-4 text-white shadow-md active:scale-[0.99]">
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 text-3xl" aria-hidden="true">
            {next.icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold tracking-wide text-amber-300 uppercase">{t.nextStep}</span>
            <span className="block text-lg leading-snug font-bold">{next.label}</span>
          </span>
          <span className="text-2xl" aria-hidden="true">
            ›
          </span>
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map((x) => (
          <Link key={x.href + x.label} href={x.href} className={`relative flex min-h-28 flex-col items-center justify-center gap-1.5 rounded-2xl p-3 text-center shadow-sm ring-1 active:scale-[0.98] ${tone[x.tone]}`}>
            <span className="text-4xl leading-none" aria-hidden="true">
              {x.icon}
            </span>
            <span className="text-base leading-tight font-bold">{x.label}</span>
            {x.badge > 0 && <span className="absolute top-3 right-3 grid min-w-7 place-items-center rounded-full bg-red-600 px-2 py-0.5 text-sm font-bold text-white">{x.badge > 99 ? "99+" : x.badge}</span>}
          </Link>
        ))}
      </div>
      <LangSwitch lang={lang} label={t.language} />
    </section>
  );
}
