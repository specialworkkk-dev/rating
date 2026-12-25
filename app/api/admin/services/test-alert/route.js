import { runUsageAlert } from "@/lib/services";
import { memLimit } from "@/lib/memLimit";
import { requireApiPerm } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The admin presses "Send a test message": a message goes to the private Telegram chat now (the usage list, or a plain test when all is fine). */
export async function POST() {
  const { user, error } = await requireApiPerm("services");
  if (error) return error;
  const rl = memLimit(`testalert:${user.email}`, { limit: 5, windowMs: 3_600_000 });
  if (!rl.ok) return Response.json({ error: "Too many tests. Try again later." }, { status: 429 });
  const r = await runUsageAlert({ force: true });
  return Response.json({ sent: r.sent, reason: r.reason || null, alerts: r.alerts.length });
}
