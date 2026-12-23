import TeamManager from "@/components/TeamManager";
import { connectDB } from "@/lib/db";
import { requirePageRole } from "@/lib/session";
import { siteUrl } from "@/lib/site";
import User from "@/models/User";

export const metadata = { title: "Team · Admin · Review Booster" };
export const dynamic = "force-dynamic";

/** The super admin adds team members, each with their own login and exactly the permissions ticked. Nobody else can open this. */
export default async function TeamPage() {
  await requirePageRole("admin");
  await connectDB();
  const [list, base] = await Promise.all([
    User.find({ role: "staff" }).select("name email permissions disabled createdAt").sort({ createdAt: -1 }).limit(200).lean(),
    siteUrl(),
  ]);
  const initial = list.map((u) => ({ id: String(u._id), name: u.name || "", email: u.email, permissions: u.permissions || [], disabled: Boolean(u.disabled), createdAt: u.createdAt?.toISOString?.() || null }));
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-xl font-bold">Team</h1>
        <p className="text-sm text-muted">
          Give other people their own admin login with only the permissions you tick. Only you (the super admin) can see this page, make changes to the team, or download the database backup. A change applies on their very next click.
        </p>
      </div>
      <TeamManager key={initial.map((m) => `${m.id}:${m.permissions.join(".")}:${m.disabled}:${m.name}`).join("|")} initial={initial} loginUrl={`${base}/app/login`} />
    </div>
  );
}
