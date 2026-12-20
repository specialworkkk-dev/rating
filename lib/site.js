import { headers } from "next/headers";

/** Just the host of the site (e.g. "reviews.example.com"), as shown in what a wallet is asked to sign. */
export async function siteDomain() {
  try {
    return new URL(await siteUrl()).host;
  } catch {
    return "";
  }
}

/** Absolute site URL: NEXT_PUBLIC_SITE_URL, else derived from the request. */
export async function siteUrl() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
