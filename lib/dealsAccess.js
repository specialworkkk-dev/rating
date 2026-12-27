import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { connectDB } from "@/lib/db";
import { cookieName, makeToken, readToken } from "@/lib/dealsAccessCore";
import { requireApiRole } from "@/lib/session";
import { SLUG_RE } from "@/lib/shopInput";
import DealsAccess from "@/models/DealsAccess";
import Shop from "@/models/Shop";

const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET is not set"); // never sign sign-in notes with a publicly known key
  return s || "dev-secret";
};

let dummy;
/** Compared against when the shop or its access is unknown, so every wrong answer takes the same time. */
export const dummyHash = () => (dummy ||= bcrypt.hashSync("not-a-real-password", 10));

export const validSlug = (s) => typeof s === "string" && s.length >= 3 && s.length <= 60 && SLUG_RE.test(s);

export async function setAccessCookie(slug, shopId, ver) {
  (await cookies()).set(cookieName(slug), makeToken(secret(), shopId, ver), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 30 * 86400,
  });
}

export async function clearAccessCookie(slug) {
  (await cookies()).set(cookieName(slug), "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}

/** The shop this visitor may manage through the password link (or null): a genuine note, for this very shop, still switched on, same password version. */
export async function shopFromAccessCookie(slug) {
  if (!validSlug(slug)) return null;
  const note = readToken(secret(), (await cookies()).get(cookieName(slug))?.value);
  if (!note) return null;
  await connectDB();
  const [shop, access] = await Promise.all([Shop.findById(note.shopId).select("_id slug name status trialEndsAt paidUntil dealsLimit dealsMaxDays dealsPrice dealsFee dealsDue dealsLocation dealsPhoto dealsLandmark dealsEntrance dealsHours publicPhone boostOn").lean(), DealsAccess.findById(note.shopId).select("on ver qrPage showCount showMessages shopPoster").lean()]);
  if (!shop || shop.slug !== slug || !access?.on || access.ver !== note.ver) return null;
  return { ...shop, qrPage: Boolean(access.qrPage), showCount: Boolean(access.showCount), showMessages: Boolean(access.showMessages), shopPoster: Boolean(access.shopPoster), boostOn: Boolean(shop.boostOn) };
}

/**
 * For the product APIs: either the signed-in owner, or someone who came through a shop's password link
 * (the page sends the shop's link name in `x-deals-slug`; a web page on another site can't add that header).
 * Returns { user: { shopId } } or { error }.
 */
export async function requireShopOwner() {
  const h = await headers();
  const slug = h.get("x-deals-slug");
  if (!slug) return requireApiRole("owner");
  const site = h.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return { error: Response.json({ error: "Forbidden" }, { status: 403 }) };
  const shop = await shopFromAccessCookie(slug);
  if (!shop) return { error: Response.json({ error: "Not signed in" }, { status: 401 }) };
  return { user: { shopId: shop._id } };
}
