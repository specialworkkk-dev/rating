import { openBackup, storeBackup } from "@/lib/backupStore";
import { bad } from "@/lib/http";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireApiRole } from "@/lib/session";

// The automatic backups in the private bucket (super admin only, like the download).
export const maxDuration = 60;
export const dynamic = "force-dynamic";

/** Download one: ?key=<its name in the bucket>. */
export async function GET(req) {
  const { user, error } = await requireApiRole("admin");
  if (error) return error;
  const rl = await rateLimit(`backup-get:${user.email}`, { limit: 10, windowMs: HOUR, failClosed: true });
  if (!rl.ok) return tooMany(rl.retryAfter);
  let file;
  try {
    file = await openBackup(new URL(req.url).searchParams.get("key"));
  } catch (err) {
    console.error("[backup] a stored backup could not be opened:", err?.message);
    return bad("The backup could not be opened. It may have been deleted. Refresh the page.", 502);
  }
  if (!file) return bad("There is no such backup", 404);
  return new Response(file.body, { headers: { "Content-Type": "application/gzip", "Content-Disposition": `attachment; filename="${file.name}"`, "Cache-Control": "no-store" } });
}

/** "Back up now". */
export async function POST() {
  const { user, error } = await requireApiRole("admin");
  if (error) return error;
  const rl = await rateLimit(`backup-now:${user.email}`, { limit: 6, windowMs: HOUR, failClosed: true });
  if (!rl.ok) return tooMany(rl.retryAfter);
  const r = await storeBackup({ accept: true });
  if (r.status === "off") return bad("Automatic backups are not set up yet.", 409);
  return r.status === "ok" ? Response.json(r) : bad(r.error, 502);
}
