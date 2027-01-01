import { bad, readJson } from "@/lib/http";
import { REPORT_ID_RE } from "@/lib/reportCore";
import { markReport } from "@/lib/reports";
import { requireApiPerm } from "@/lib/session";

/** Mark something a customer reported as solved, or open it again: { id, solved }. */
export async function PATCH(req) {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  const { id, solved } = await readJson(req);
  if (typeof id !== "string" || !REPORT_ID_RE.test(id) || typeof solved !== "boolean") return bad("Invalid");
  return Response.json({ ok: true, changed: await markReport(id, solved, user.email) });
}
