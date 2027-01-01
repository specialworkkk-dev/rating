/** @type {import('next').NextConfig} */
// A marker that changes with every deploy, so installed apps notice a new
// version (see public/sw.js).
const BUILD_ID = process.env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_DEPLOYMENT_ID || String(Date.now());

const nextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: BUILD_ID },
  experimental: {
    // Fewer, larger files for customers: most open one rating page from a QR
    // code and leave, so each extra request costs more than a bigger file.
    // (Every request counts towards Vercel's request allowance.)
    turbopackChunking: {
      priorityRoutes: [/^\/r\//],
      firstPageLoadPriority: 0.9,
      requestCost: 1_000_000,
      minChunkSize: 150_000,
      maxMergeChunkSize: 2_000_000,
      maxChunkCountPerGroup: 2,
    },
    // The stylesheet (~10 KB, Tailwind) goes inside the page: one request less.
    inlineCss: true,
    // Revisiting a page within 30 s is instant (client cache). Actions like
    // "mark as read" call router.refresh(), which still fetches fresh data.
    // Prefetched tabs ("static") are also kept for at most 30 s, so numbers
    // and new complaints are never more than half a minute old.
    staleTimes: { dynamic: 30, static: 30 },
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
  },
  // The QR poster reads these fonts from disk; make sure they ship with the
  // serverless functions on Vercel.
  // The owner/admin app moved under /app (so an installed app only claims
  // /app/... links, never customers' /r/... rating links). Old addresses forward.
  // The Nearby Deals home page is saved once per language (app/nearby/l/[lang]). A visitor who chose Hindi or Gujarati (a cookie), or whose phone asks for
  // one of them and who has not chosen, is served that copy at the same address; everyone else the English one. Done before any page runs, so it costs no waiting.
  async rewrites() {
    const cookie = (v) => [{ type: "cookie", key: "rb_lang", value: `^${v}$` }];
    const phone = (v) => [{ type: "header", key: "accept-language", value: `^${v}.*` }];
    const unchosen = [{ type: "cookie", key: "rb_lang" }];
    return {
      beforeFiles: [
        { source: "/nearby", has: cookie("hi"), destination: "/nearby/l/hi" },
        { source: "/nearby", has: cookie("gu"), destination: "/nearby/l/gu" },
        { source: "/nearby", missing: unchosen, has: phone("hi"), destination: "/nearby/l/hi" },
        { source: "/nearby", missing: unchosen, has: phone("gu"), destination: "/nearby/l/gu" },
        { source: "/nearby", destination: "/nearby/l/en" },
        { source: "/api/nearby/look", destination: "/api/nearby/look/now" },
      ],
    };
  },
  async redirects() {
    return [
      { source: "/nearby/l/:lang((?!(?:en|hi|gu)$)[^/]+)", destination: "/nearby", permanent: false }, // no other language: made-up ones must not be saved as pages
      { source: "/api/nearby/look/:any", destination: "/api/nearby/look", permanent: false },
      { source: "/login", destination: "/app/login", permanent: false },
      { source: "/dashboard/:path*", destination: "/app/dashboard/:path*", permanent: false },
      { source: "/admin/:path*", destination: "/app/admin/:path*", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
          // Not a full script policy (that would stop the cached rating pages), but it shuts the doors that
          // don't need scripts: plugins, a swapped <base> address, forms posting elsewhere, framing by other sites.
          { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" },
        ],
      },
      // The last matching rule wins for a header, so these come after the site-wide one. Only the pages that ask for the phone's
      // location may use it: finding nearby shops, and a shop setting its own location (a permission belongs to the page the visit
      // started on, so the whole owner app and the whole Nearby app allow it, not just the one screen). Rating pages never do.
      {
        source: "/nearby/:path*", // (the microphone: searching by voice, components/useVoice.js)
        headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self), payment=()" }],
      },
      {
        source: "/deals/:path*", // (the microphone: a lari owner adds a product by speaking, components/SpeakProduct.jsx)
        headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self), payment=()" }],
      },
      {
        source: "/app/:path*",
        headers: [{ key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self), payment=()" }],
      },
      // Pictures and fonts that ship with the app: kept by the phone for a week (then refreshed quietly in the background),
      // instead of being asked about again on every open. Every request saved is one less for the servers to answer.
      // Icons carry ?v=N in their address, so a new design is fetched at once when N is raised.
      {
        source: "/:dir(icons|fonts)/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
      {
        source: "/:file(icon.png|rbt-coin.png)",
        headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }],
      },
      {
        // Phones must always fetch the latest service workers (owner app, customer offers and the Nearby Deals app).
        source: "/:file(sw|offers-sw|nearby-sw|deals-sw).js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
      {
        source: "/:file(manifest|nearby).webmanifest",
        headers: [{ key: "Content-Type", value: "application/manifest+json" }],
      },
    ];
  },
  outputFileTracingIncludes: {
    "/api/dashboard/qr": ["./assets/fonts/**"],
    "/api/deals/[slug]/qr": ["./assets/fonts/**"],
    "/api/admin/shops/[id]/qr": ["./assets/fonts/**"],
  },
};

export default nextConfig;
