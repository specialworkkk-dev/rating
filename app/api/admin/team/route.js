import bcrypt from "bcryptjs";
import { connectDB } from "@/lib/db";
import { bad, clean, readJson } from "@/lib/http";
import { cleanPermissions } from "@/lib/permissions";
import { requireApiRole } from "@/lib/session";
import { isValidEmail } from "@/lib/shopInput";
import { checkTeamPassword } from "@/lib/teamPassword";
import User from "@/models/User";

/** The team members (staff only; never the password). The super admin is the only one who can use this. */
export async function GET() {
  const { error } = await requireApiRole("admin");
  if (error) return error;
  await connectDB();
  const list = await User.find({ role: "staff" }).select("name email permissions disabled createdAt passwordChangedAt").sort({ createdAt: -1 }).limit(200).lean();
  return Response.json({ team: list.map((u) => ({ id: String(u._id), name: u.name || "", email: u.email, permissions: u.permissions || [], disabled: Boolean(u.disabled), createdAt: u.createdAt })) });
}

/** Add a team member. Body: { name, email, password, permissions: [] }. */
export async function POST(req) {
  const { user, error } = await requireApiRole("admin");
  if (error) return error;
  const body = await readJson(req);
  const name = clean(body.name, 60);
  const email = clean(body.email, 200).toLowerCase();
  if (name.length < 2) return bad("Enter their name");
  if (!isValidEmail(email)) return bad("Enter a valid email");
  const problem = checkTeamPassword(body.password);
  if (problem) return bad(problem);
  await connectDB();
  if (await User.findOne({ email }).select("_id").lean()) return bad("Another account already uses that email", 409);
  const created = await User.create({
    name,
    email,
    role: "staff",
    permissions: cleanPermissions(body.permissions),
    passwordHash: await bcrypt.hash(body.password, 10),
    passwordChangedAt: new Date(),
    createdBy: user._id,
  });
  return Response.json({ member: { id: String(created._id), name, email, permissions: created.permissions, disabled: false, createdAt: created.createdAt } }, { status: 201 });
}
