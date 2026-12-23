import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { bad, clean, readJson } from "@/lib/http";
import { cleanPermissions } from "@/lib/permissions";
import { requireApiRole } from "@/lib/session";
import { checkTeamPassword } from "@/lib/teamPassword";
import User from "@/models/User";

/**
 * Change a team member (super admin only). Body: any of { name, permissions, disabled, password }.
 * New permissions apply on their very next click. A new password, or switching them off, signs them out everywhere.
 */
export async function PATCH(req, { params }) {
  const { error } = await requireApiRole("admin");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid id");
  const body = await readJson(req);
  await connectDB();
  const member = await User.findOne({ _id: id, role: "staff" }); // never the super admin or an owner
  if (!member) return bad("Team member not found", 404);

  let signOut = false;
  if (typeof body.name === "string") {
    const name = clean(body.name, 60);
    if (name.length < 2) return bad("Enter their name");
    member.name = name;
  }
  if (body.permissions !== undefined) member.permissions = cleanPermissions(body.permissions);
  if (typeof body.disabled === "boolean") {
    if (body.disabled && !member.disabled) signOut = true;
    member.disabled = body.disabled;
  }
  if (body.password !== undefined) {
    const problem = checkTeamPassword(body.password);
    if (problem) return bad(problem);
    member.passwordHash = await bcrypt.hash(body.password, 10);
    member.passwordChangedAt = new Date();
    signOut = true;
  }
  if (signOut) member.pwv = (member.pwv || 0) + 1;
  await member.save();
  return Response.json({ member: { id: String(member._id), name: member.name || "", email: member.email, permissions: member.permissions, disabled: Boolean(member.disabled) } });
}

/** Remove a team member for good. */
export async function DELETE(_req, { params }) {
  const { error } = await requireApiRole("admin");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid id");
  await connectDB();
  const res = await User.deleteOne({ _id: id, role: "staff" });
  if (!res.deletedCount) return bad("Team member not found", 404);
  return Response.json({ ok: true });
}
