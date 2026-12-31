import { storeBackup } from "@/lib/backupStore";
import { cronAuthorized } from "@/lib/cronAuth";

// Every night from Vercel Cron (vercel.json), some time after the clean-up. Does nothing until R2_BACKUP_BUCKET is set (lib/backupBucket.js).
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req) {
  if (!cronAuthorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const r = await storeBackup();
  console.log("[backup]", JSON.stringify(r));
  return Response.json(r, { status: r.status === "error" ? 500 : 200 });
}
