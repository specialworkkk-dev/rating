import { approveMilestone, dismissMilestone, setMilestoneAutoPublish } from "@/lib/coinMilestones";
import { bad, readJson } from "@/lib/http";
import { requireApiRole } from "@/lib/session";

/**
 * Admin: decide a milestone that is waiting for approval.
 * Body: { action: "approve" | "dismiss", id } or { action: "auto", on: boolean }.
 */
export async function POST(req) {
  const { user, error } = await requireApiRole("admin");
  if (error) return error;
  const body = await readJson(req);
  if (body.action === "auto") {
    if (typeof body.on !== "boolean") return bad("on must be true or false");
    await setMilestoneAutoPublish(body.on, user.email);
    return Response.json({ ok: true });
  }
  if (typeof body.id !== "string" || !/^[A-Za-z0-9]{1,20}$/.test(body.id)) return bad("Bad milestone");
  if (body.action !== "approve" && body.action !== "dismiss") return bad("Action must be approve or dismiss");
  const r = body.action === "approve" ? await approveMilestone(body.id) : await dismissMilestone(body.id);
  return r.ok ? Response.json({ ok: true }) : bad(r.error, 409);
}
