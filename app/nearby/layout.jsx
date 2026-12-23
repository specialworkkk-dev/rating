import { preconnect } from "react-dom";

export const metadata = {
  title: "Nearby Deals",
  description: "See which shops near you have products on discount today, with directions and a call button.",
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
  return <div className="min-h-dvh bg-stone-50">{children}</div>;
}
