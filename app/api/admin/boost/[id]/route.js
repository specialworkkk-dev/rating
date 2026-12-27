import { adminAction } from "@/lib/boost";
import { bad, readJson } from "@/lib/http";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireApiPerm } from "@/lib/session";

export const dynamic = "force-dynamic";

/** The admin acts on one booking. Body: { action: "approve" | "paid" | "reject" | "cancel", note?, ref?, startsOn? }. */
export async function PATCH(req, { params }) {
  const { user, error } = await requireApiPerm("deals_billing");
  if (error) return error;
  const rl = await rateLimit(`boostact:${user.email}`, { limit: 300, windowMs: HOUR, failClosed: true });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const { id } = await params;
  const body = await readJson(req);
  if (typeof body.action !== "string") return bad("Choose an action");
  const r = await adminAction(id, body.action, { by: user.email, note: body.note, ref: body.ref, startsOn: body.startsOn });
  if (r.error) return Response.json({ error: r.error, code: r.code }, { status: r.status || 400 });
  return Response.json(r);
}
