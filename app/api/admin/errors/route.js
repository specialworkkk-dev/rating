import { markErrors } from "@/lib/errorLog";
import { bad, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";

/** Mark an error as solved, or open it again: { id, solved }. All open ones at once: { all: true, before } (`before`: when the page was read, so a newer one stays open). */
export async function PATCH(req) {
  const { user, error } = await requireApiPerm("services");
  if (error) return error;
  const { id, solved, all, before } = await readJson(req);
  if (all === true) {
    const at = new Date(typeof before === "string" ? before : NaN);
    if (Number.isNaN(at.getTime())) return bad("Reload the page and try again");
    return Response.json({ ok: true, changed: await markErrors({ solved: true, before: at }, user.email) });
  }
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{22}$/.test(id) || typeof solved !== "boolean") return bad("Invalid");
  return Response.json({ ok: true, changed: await markErrors({ id, solved }, user.email) });
}
