import { after } from "next/server";

// The outside scheduler gives up on an address that takes longer than about half a minute, and may switch the job off after enough of those.
const WAIT_MS = 20_000;

/** Answer with what the work gives; when it takes longer than the scheduler likes to wait, answer "running" and finish the work after that. */
export async function answerSoon(work, answer) {
  after(() => work.catch((err) => console.error("[cron] failed:", err?.message))); // keeps the server at it until it is done
  let timer;
  const late = new Promise((r) => (timer = setTimeout(r, WAIT_MS, null)));
  const result = await Promise.race([work, late]).finally(() => clearTimeout(timer));
  return result ? answer(result) : Response.json({ status: "running" }, { status: 202 });
}
