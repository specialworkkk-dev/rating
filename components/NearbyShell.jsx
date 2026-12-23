import Link from "next/link";
import NearbyInstall, { InstallChip } from "@/components/NearbyInstall";
import NearbyRegister from "@/components/NearbyRegister";
import { NbLangProvider, NbLangSwitch } from "@/components/NbLang";
import ProductSheet from "@/components/ProductSheet";
import { nbt } from "@/lib/nearbyLang";

/** The frame of every customer-app page: top bar with the language buttons, the product pop-up, the install prompt and the footer. */
export default function NearbyShell({ lang, children }) {
  const t = nbt(lang);
  return (
    <NbLangProvider lang={lang}>
      <div lang={lang} className="nb-i18n">
      <NearbyRegister />
      <NearbyInstall />
      <ProductSheet />
      <header className="sticky top-0 z-30 border-b border-white/10 bg-emerald-950 text-white shadow-md">
        <div className="mx-auto flex max-w-xl items-center gap-2 px-4 py-2.5 lg:max-w-6xl lg:px-6">
          <Link href="/nearby" className="flex min-w-0 items-center gap-2.5 text-lg font-black tracking-tight">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-lg shadow-md ring-1 ring-amber-200/60" aria-hidden="true">🏷️</span>
            <span className="min-w-0 leading-none">
              Nearby Deals
              <span className="mt-0.5 block truncate text-[10px] font-semibold tracking-[0.16em] text-amber-300 uppercase">{t.tagline}</span>
            </span>
          </Link>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <NbLangSwitch compact />
            <InstallChip />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-4 pb-10 lg:max-w-6xl lg:px-6">{children}</main>
      <footer className="mx-auto max-w-xl space-y-2 px-4 pb-28 text-center text-xs text-stone-500 lg:max-w-6xl">
        <NbLangSwitch className="justify-center" />
        <p className="font-semibold text-stone-600">{t.footNote}</p>
        <p><Link href="/nearby/privacy" className="underline">{t.privacy}</Link></p>
      </footer>
      </div>
    </NbLangProvider>
  );
}
