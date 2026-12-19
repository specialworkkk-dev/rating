import { cleanMilestones } from "@/lib/coinMilestonesCore";
import { readCoinSettings, saveMilestones } from "@/lib/coinSettings";
import { bad, readJson } from "@/lib/http";
import { requireApiRole } from "@/lib/session";

/** Admin: save the whole-app milestones. Body: { on: boolean, milestones: [{ id?, scans, title, message, kind, bonusRbt, txUrl }] }. */
export async function PUT(req) {
  const { user, error } = await requireApiRole("admin");
  if (error) return error;
  const body = await readJson(req);
  if (typeof body.on !== "boolean") return bad("on must be true or false");
  const current = await readCoinSettings();
  const { value, error: problem } = cleanMilestones(body.milestones, current.milestones);
  if (problem) return bad(problem);
  if (body.on && value.length === 0) return bad("Add at least one milestone before turning this on");
  await saveMilestones({ on: body.on, milestones: value }, user.email);
  const fresh = await readCoinSettings();
  return Response.json({ ok: true, milestonesOn: fresh.milestonesOn, milestones: fresh.milestones });
}
