import { networkOf } from "@/lib/crowdLimit";
import { appOf } from "@/lib/errorLogCore";
import { recordError } from "@/lib/errorLog";
import { memLimit } from "@/lib/memLimit";
import { after } from "next/server";

const MAX_BODY = 8_000;
const HOUR = 3_600_000;

/**
 * An error on somebody's phone or computer (components/ErrorWatch.jsx). Body: { path, message, stack }. Nothing about the person is kept.
 * The answer is always the same, so it tells nobody anything.
 */
export async function POST(req) {
  const ok = new Response(null, { status: 204 });
  const net = networkOf(req);
  if (!memLimit(`err:${net.key}`, { limit: net.shared ? 200 : 40, windowMs: HOUR, bucket: "err" }).ok || !memLimit("err-all", { limit: 3000, windowMs: HOUR, bucket: "err-all" }).ok) return ok;
  if (Number(req.headers.get("content-length") || 0) > MAX_BODY) return ok;
  try {
    const text = await req.text();
    if (text.length > MAX_BODY) return ok;
    const { path, message, stack } = JSON.parse(text);
    if (typeof path !== "string" || !path.startsWith("/") || typeof message !== "string") return ok;
    after(() => recordError({ kind: "phone", app: appOf(path), where: path, message, stack: typeof stack === "string" ? stack : "" }));
  } catch {
    /* not a report */
  }
  return ok;
}
