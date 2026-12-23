import Link from "next/link";
import { preconnect } from "react-dom";
import NearbyInstall, { InstallChip } from "@/components/NearbyInstall";
import NearbyRegister from "@/components/NearbyRegister";
import ProductSheet from "@/components/ProductSheet";

export const metadata = {
  title: "Nearby Deals",
  description: "See which shops near you have products on discount today, with directions and a call button.",
  manifest: "/nearby.webmanifest",
  appleWebApp: { capable: true, title: "Nearby Deals", statusBarStyle: "default" },
  icons: { icon: "/icons/nearby-192.png?v=3", apple: "/icons/nearby-apple-touch.png?v=3" },
};
export const viewport = { themeColor: "#064e3b" };

/** The photo store's address, so the phone opens that connection while the page is still loading (saves a visible delay on the first photo). */
function photoOrigin() {
  try {
    return process.env.R2_PUBLIC_URL ? new URL(process.env.R2_PUBLIC_URL.trim()).origin : null;
  } catch {
    return null;
  }
}

export default function NearbyLayout({ children }) {
  const origin = photoOrigin();
  if (origin) preconnect(origin);
  return (
    <div className="min-h-dvh bg-stone-50">
      <NearbyRegister />
      <NearbyInstall />
      <ProductSheet />
      <header className="sticky top-0 z-30 border-b border-white/10 bg-emerald-950/95 text-white shadow-md backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-2 px-4 py-2.5 lg:max-w-6xl lg:px-6">
          <Link href="/nearby" className="flex items-center gap-2.5 text-lg font-black tracking-tight">
            <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-lg shadow-md ring-1 ring-amber-200/60" aria-hidden="true">🏷️</span>
            <span className="leading-none">
              Nearby Deals
              <span className="mt-0.5 block text-[10px] font-semibold tracking-[0.16em] text-amber-300 uppercase">Offers from shops near you</span>
            </span>
          </Link>
          <InstallChip />
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-4 pb-10 lg:max-w-6xl lg:px-6">{children}</main>
      <footer className="mx-auto max-w-xl px-4 pb-28 text-center text-xs text-stone-500 lg:max-w-6xl">
        <p className="font-semibold text-stone-600">Real offers from local shops. Prices are set by the shops.</p>
        <p className="mt-1"><Link href="/nearby/privacy" className="underline">Privacy</Link></p>
      </footer>
    </div>
  );
}
