import Link from "next/link";
import NearbyInstall, { InstallChip } from "@/components/NearbyInstall";
import NbToast from "@/components/NbToast";
import PullToRefresh from "@/components/PullToRefresh";
import NearbyRegister from "@/components/NearbyRegister";
import { NbLangProvider, NbLangSwitch } from "@/components/NbLang";
import ProductSheet from "@/components/ProductSheet";
import LkIcon from "@/components/look/LkIcon";
import LkMark from "@/components/look/LkMark";
import { nbt } from "@/lib/nearbyLang";

/**
 * The frame of every customer-app page: top bar with the language buttons, the product pop-up, the install prompt and the footer.
 * `look`: the new look is on (Admin → Deals). It only changes how things are drawn. `lookAt`: when that was last changed (LkMark keeps an open app up to date).
 */
export default function NearbyShell({ lang, look = false, lookAt = 0, optsAt = 0, children }) {
  const t = nbt(lang);
  return (
    <NbLangProvider lang={lang} look={look}>
      <LkMark on={look} at={lookAt} optsAt={optsAt} />
      <div lang={lang} className={look ? "nb-i18n lk" : "nb-i18n"}>
      <a href="#nb-main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[90] focus:rounded-xl focus:bg-amber-300 focus:px-4 focus:py-2.5 focus:font-bold focus:text-emerald-950 focus:shadow-xl">{t.skipToContent}</a>
      <noscript><p className="bg-amber-100 px-4 py-3 text-center text-sm font-bold text-amber-950">{t.noscriptMsg}</p></noscript>
      <NbToast />
      <NearbyRegister />
      <NearbyInstall />
      <ProductSheet />
      <PullToRefresh />
      {look ? (
        <header style={{ viewTransitionName: "nb-header" }} className="lk-head">
          <div className="lk-head-in">
            <Link prefetch={false} href="/nearby" data-nav="back" className="lk-logo">
              <LkIcon name="tag" className="text-[#ffcb2e]" />
              <span className="lk-cut">Nearby Deals</span>
            </Link>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              <InstallChip />
              <NbLangSwitch compact />
            </div>
          </div>
        </header>
      ) : (
      <header style={{ viewTransitionName: "nb-header" }} className="sticky top-0 z-30 border-b border-white/10 bg-emerald-950 text-white shadow-md">
        <div className="mx-auto flex max-w-xl items-center gap-2 px-4 py-2.5 lg:max-w-6xl lg:px-6">
          <Link prefetch={false} href="/nearby" data-nav="back" className="flex min-w-0 items-center gap-2.5 text-lg font-black tracking-tight">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-lg shadow-md ring-1 ring-amber-200/60" aria-hidden="true">🏷️</span>
            <span className="min-w-0 leading-none">
              <span className="block truncate">Nearby Deals</span>
              <span className="mt-0.5 block truncate text-xs font-semibold tracking-[0.16em] text-amber-300 uppercase">{t.tagline}</span>
            </span>
          </Link>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <NbLangSwitch compact />
            <InstallChip />
          </div>
        </div>
      </header>
      )}
      <main id="nb-main" tabIndex={-1} className="mx-auto max-w-xl px-4 py-4 pb-10 lg:max-w-6xl lg:px-6 outline-none">{children}</main>
      <footer className="mx-auto max-w-xl space-y-2 px-4 pb-28 text-center text-xs text-stone-500 lg:max-w-6xl">
        <NbLangSwitch className="justify-center" />
        <p className="font-semibold text-stone-600">{t.footNote}</p>
        <p><Link prefetch={false} href="/nearby/privacy" className="underline">{t.privacy}</Link></p>
      </footer>
      </div>
    </NbLangProvider>
  );
}
