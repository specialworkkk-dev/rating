import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import User from "@/models/User";

export const ADMIN_SESSION_MS = 12 * 60 * 60 * 1000;

/** A browser says when a request comes from another website; the app's own pages never do. */
async function fromOtherSite() {
  try {
    const site = (await headers()).get("sec-fetch-site");
    return Boolean(site) && site !== "same-origin" && site !== "none";
  } catch {
    return false;
  }
}

/**
 * The signed-in user, freshly loaded from the DB so that role and shop
 * changes (or a deleted account) take effect immediately, not at token expiry.
 */
export const currentUser = cache(async () => {
  // cache(): one lookup per request, even when the layout and the page both ask.
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  await connectDB();
  const user = await User.findById(id).select("-passwordHash").lean();
  // A login from before the last password change no longer counts.
  if (!user || (user.pwv || 0) !== (session.user.pwv || 0)) return null;
  // The admin can move money-like things (burns, backups, posts): their login lasts 12 hours, not 30 days.
  // A login from before this rule has no time stamp and must log in once more.
  if (user.role === "admin" && Date.now() - (session.user.loginAt || 0) > ADMIN_SESSION_MS) return null;
  return user;
});

/** For pages: redirect to /login (or the right home) unless the role matches. */
export async function requirePageRole(role) {
  const user = await currentUser();
  if (!user) redirect("/app/login");
  if (user.role !== role) redirect(homeFor(user));
  return user;
}

/** For API routes: returns { user } or { error: Response }. */
export async function requireApiRole(role) {
  // Defence in depth on top of the SameSite cookie: a signed-in API call that a browser says came
  // from another website is refused.
  if (await fromOtherSite()) return { error: Response.json({ error: "Forbidden" }, { status: 403 }) };
  const user = await currentUser();
  if (!user) return { error: Response.json({ error: "Not signed in" }, { status: 401 }) };
  if (user.role !== role) return { error: Response.json({ error: "Forbidden" }, { status: 403 }) };
  if (role === "owner" && !user.shopId) {
    return { error: Response.json({ error: "No shop linked to this account" }, { status: 403 }) };
  }
  return { user };
}

export function homeFor(user) {
  return user?.role === "admin" ? "/app/admin" : "/app/dashboard";
}
