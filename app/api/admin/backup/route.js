import { backupText, noteBackup } from "@/lib/backupStore";
import { connectDB } from "@/lib/db";
import { asMade } from "@/lib/fileStream";
import { HOUR, rateLimit, tooMany } from "@/lib/rateLimit";
import { requireApiRole } from "@/lib/session";

// Download a backup of the database (admin only).
//   ?type=essential  shops, logins, feedback, all figures, settings (small)
//   ?type=full       the same plus raw ratings, scans, taps and likes
// Format: gzip-compressed lines of MongoDB Extended JSON, one record per
// line ({"c": collection, "d": document}), so ids and dates survive exactly.
// Restore with: node scripts/restore.mjs <file>
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req) {
  const { user, error } = await requireApiRole("admin");
  if (error) return error;
  const rl = await rateLimit(`backup:${user.email}`, { limit: 6, windowMs: HOUR, failClosed: true });
  if (!rl.ok) return tooMany(rl.retryAfter);
  await connectDB();
  const type = new URL(req.url).searchParams.get("type") === "full" ? "full" : "essential";
  const now = new Date();
  const counts = {};

  async function* file() {
    try {
      yield* backupText({ type, now, counts });
    } catch (err) {
      console.error("[backup] failed", err?.message);
      throw err; // the download fails too, so nobody keeps half a file
    }
    // Remember it for the Services page. A failure here never breaks the file.
    await noteBackup({ $set: { lastBackup: { at: now, type, counts } } }).catch((err) => console.error("[backup] could not record the backup", err?.message));
  }

  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(now);
  return new Response(asMade(file()).pipeThrough(new CompressionStream("gzip")), {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="review-booster-${type}-backup-${day}.ndjson.gz"`,
      "Cache-Control": "no-store",
    },
  });
}
