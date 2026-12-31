import { preconnect } from "react-dom";
import ErrorWatch from "@/components/ErrorWatch";
import NbNav from "@/components/NbNav";
import "@/components/look/look.css";

const DESC = "See which shops near you have products on discount today, with directions and a call button.";

export const metadata = {
  // Full web addresses for the share picture (WhatsApp, Facebook, X read these when a link is pasted).
  ...(process.env.NEXT_PUBLIC_SITE_URL ? { metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")) } : {}),
  title: "Nearby Deals",
  description: DESC,
  applicationName: "Nearby Deals",
  alternates: { canonical: "/nearby" },
  openGraph: { type: "website", siteName: "Nearby Deals", title: "Nearby Deals: offers from shops near you", description: DESC, url: "/nearby", locale: "en_IN", images: [{ url: "/icons/nearby-512.png", width: 512, height: 512, alt: "Nearby Deals" }] },
  twitter: { card: "summary", title: "Nearby Deals: offers from shops near you", description: DESC, images: ["/icons/nearby-512.png"] },
  formatDetection: { telephone: false },
  manifest: "/nearby.webmanifest",
  appleWebApp: { capable: true, title: "Nearby Deals", statusBarStyle: "default" },
  icons: { icon: "/icons/nearby-192.png?v=4", apple: "/icons/nearby-apple-touch.png?v=4" },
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

// The frame (top bar, footer, pop-ups) is in components/NearbyShell.jsx: each page puts it on in its own language.
export default function NearbyLayout({ children }) {
  const origin = photoOrigin();
  if (origin) preconnect(origin);
  return (
    <div className="min-h-dvh bg-stone-50">
      <ErrorWatch />
      <NbNav />
      {children}
    </div>
  );
}
