import DealsRegister from "@/components/DealsRegister";
import ErrorWatch from "@/components/ErrorWatch";
import LkEarly from "@/components/look/LkEarly";
import "@/components/look/look.css";
import { validSlug } from "@/lib/dealsAccess";
import { getLook } from "@/lib/nearbyOpts";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  if (!validSlug(slug)) return { title: "Products on discount" };
  return {
    title: "Products on discount",
    manifest: `/deals/${slug}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: "My products", statusBarStyle: "default" },
    icons: { icon: "/icon.png?v=4", apple: "/icons/apple-touch-icon.png?v=4" },
    robots: { index: false, follow: false },
  };
}
/** The colour of the phone's own top bar goes with the look that is on. */
export async function generateViewport() {
  return { themeColor: (await getLook()).lookLari ? "#064e3b" : "#0369a1" };
}

/** A shop's own small page: no menu, no links to anything else. */
export default async function DealsLinkLayout({ children, params }) {
  const { slug } = await params;
  const { lookLari, blind } = await getLook();
  return (
    <div className="min-h-dvh bg-stone-50">
      <LkEarly on={blind ? null : lookLari} />
      <ErrorWatch />
      <DealsRegister slug={slug} />
      {children}
    </div>
  );
}
