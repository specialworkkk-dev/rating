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
  icons: { icon: "/icons/nearby-192.png?v=2", apple: "/icons/nearby-apple-touch.png?v=2" },
};
export const viewport = { themeColor: "#fcd34d" };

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
      <header className="sticky top-0 z-10 border-b border-amber-200/70 bg-amber-300/95 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-2 px-4 py-2.5">
          <Link href="/nearby" className="flex items-center gap-2 text-lg font-black tracking-tight text-stone-900">
            <span className="grid size-8 place-items-center rounded-lg bg-emerald-700 text-base shadow-sm" aria-hidden="true">🏷️</span> Nearby Deals
          </Link>
          <InstallChip />
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-4 pb-10">{children}</main>
      <footer className="mx-auto max-w-xl px-4 pb-8 text-center text-xs text-stone-500">
        <Link href="/nearby/privacy" className="underline">Privacy</Link>
      </footer>
    </div>
  );
}
