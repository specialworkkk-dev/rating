import { connectDB } from "@/lib/db";
import { validSlug } from "@/lib/dealsAccess";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

// One small app per shop, so the owner can put the products page on the phone's home screen.
export async function GET(_req, { params }) {
  const { slug } = await params;
  if (!validSlug(slug)) return new Response("Not found", { status: 404 });
  await connectDB();
  const shop = await Shop.findOne({ slug }).select("_id name").lean();
  const access = shop ? await DealsAccess.findById(shop._id).select("on").lean() : null;
  if (!access?.on) return new Response("Not found", { status: 404 });
  return Response.json(
    {
      id: `/deals/${slug}`,
      name: shop.name,
      short_name: shop.name.slice(0, 12),
      description: "Your products on discount, shown to people nearby.",
      start_url: `/deals/${slug}?source=app`,
      scope: `/deals/${slug}`,
      display: "standalone",
      orientation: "portrait",
      related_applications: [{ platform: "webapp", url: `/deals/${slug}/manifest.webmanifest` }], // lets the page ask whether the real app is on the phone
      background_color: "#fafaf9",
      theme_color: "#0369a1",
      icons: [
        { src: "/icons/icon-192.png?v=4", sizes: "192x192", type: "image/png", purpose: "any" },
        { src: "/icons/icon-512.png?v=4", sizes: "512x512", type: "image/png", purpose: "any" },
        { src: "/icons/maskable-512.png?v=4", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=600" } }
  );
}
