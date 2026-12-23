import DealsRegister from "@/components/DealsRegister";
import { validSlug } from "@/lib/dealsAccess";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  if (!validSlug(slug)) return { title: "Products on discount" };
  return {
    title: "Products on discount",
    manifest: `/deals/${slug}/manifest.webmanifest`,
    appleWebApp: { capable: true, title: "My products", statusBarStyle: "default" },
    icons: { icon: "/icon.png?v=3", apple: "/icons/apple-touch-icon.png?v=3" },
    robots: { index: false, follow: false },
  };
}
export const viewport = { themeColor: "#0369a1" };

/** A shop's own small page: no menu, no links to anything else. */
export default async function DealsLinkLayout({ children, params }) {
  const { slug } = await params;
  return (
    <div className="min-h-dvh bg-stone-50">
      <DealsRegister slug={slug} />
      {children}
    </div>
  );
}
