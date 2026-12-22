import Link from "next/link";
import NearbyInstall, { InstallChip } from "@/components/NearbyInstall";
import NearbyRegister from "@/components/NearbyRegister";

export const metadata = {
  title: "Nearby Deals",
  description: "See which shops near you have products on discount today, with directions and a call button.",
  manifest: "/nearby.webmanifest",
  appleWebApp: { capable: true, title: "Nearby Deals", statusBarStyle: "default" },
  icons: { icon: "/icons/nearby-192.png", apple: "/icons/nearby-apple-touch.png" },
};
export const viewport = { themeColor: "#0369a1" };

export default function NearbyLayout({ children }) {
  return (
    <div className="min-h-dvh bg-stone-50">
      <NearbyRegister />
      <NearbyInstall />
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center gap-2 px-4 py-3">
          <Link href="/nearby" className="flex items-center gap-2 text-lg font-extrabold text-sky-800">
            <span aria-hidden="true">🏷️</span> Nearby Deals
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
