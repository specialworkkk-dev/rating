import { headers } from "next/headers";
import { redirect } from "next/navigation";
import mongoose from "mongoose";
import { cache } from "react";
import { auth } from "@/lib/auth";
import { can, canAny, firstAllowedPage, isTeamMember } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import Shop from "@/models/Shop";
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
const userAndShop = cache(async () => {
  // cache(): one lookup per request, even when the layout and the page both ask.
  const session = await auth();
  const id = session?.user?.id;
  if (!id || !mongoose.isValidObjectId(id)) return null;
  await connectDB();
  // The user and their shop in ONE round trip to the database (every owner page needs both; a second trip is a
  // visible wait when the database is not next door).
  const [row] = await User.aggregate([
    { $match: { _id: new mongoose.Types.ObjectId(id) } },
    { $limit: 1 },
    { $lookup: { from: Shop.collection.name, localField: "shopId", foreignField: "_id", as: "shop" } },
    { $project: { passwordHash: 0 } },
  ]);
  if (!row) return null;
  const { shop: shops, ...user } = row;
  // A login from before the last password change no longer counts.
  if ((user.pwv || 0) !== (session.user.pwv || 0)) return null;
  // The admin can move money-like things (burns, backups, posts): their login lasts 12 hours, not 30 days.
  // A login from before this rule has no time stamp and must log in once more.
  if (isTeamMember(user) && Date.now() - (session.user.loginAt || 0) > ADMIN_SESSION_MS) return null;
  // A team member who was switched off stops working at once, not at the end of their login.
  if (user.role === "staff" && user.disabled) return null;
  return { user, shop: shops[0] || null };
});

export const currentUser = cache(async () => (await userAndShop())?.user ?? null);

/** The signed-in owner's shop, from the same lookup as the user (null if none). Call after requirePageRole/currentUser. */
export const currentUserShop = async () => (await userAndShop())?.shop ?? null;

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

/** For pages every team member may open (the admin layout, change password): the super admin or any staff member. */
export async function requireTeamMember() {
  const user = await currentUser();
  if (!user) redirect("/app/login");
  if (!isTeamMember(user)) redirect(homeFor(user));
  return user;
}

/**
 * For admin pages: the super admin, or a team member who has (at least one of) these permissions. Anyone else goes to
 * their own home, or, for a team member missing this one, to the first admin page they may open.
 */
export async function requirePagePerm(...perms) {
  const user = await currentUser();
  if (!user) redirect("/app/login");
  if (!isTeamMember(user)) redirect(homeFor(user));
  if (!canAny(user, perms.flat())) redirect(firstAllowedPage(user));
  return user;
}

/** For admin API routes: the super admin, or a team member with (at least one of) these permissions. Returns { user } or { error }. */
export async function requireApiPerm(...perms) {
  if (await fromOtherSite()) return { error: Response.json({ error: "Forbidden" }, { status: 403 }) };
  const user = await currentUser();
  if (!user) return { error: Response.json({ error: "Not signed in" }, { status: 401 }) };
  if (!canAny(user, perms.flat())) return { error: Response.json({ error: "You don’t have permission to do this." }, { status: 403 }) };
  return { user };
}

/** Like requireApiPerm but ALL of them are needed (one request that touches several areas). */
export async function requireApiAll(perms) {
  const r = await requireApiPerm(perms[0]);
  if (r.error) return r;
  for (const p of perms.slice(1)) if (!can(r.user, p)) return { error: Response.json({ error: "You don’t have permission to do this." }, { status: 403 }) };
  return r;
}

export function homeFor(user) {
  return isTeamMember(user) ? "/app/admin" : "/app/dashboard";
}
