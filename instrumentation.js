// Next.js calls these by itself (node_modules/next/dist/docs: instrumentation). They keep the app's errors for Admin → Services → Errors.
// They only listen: what a page or an API answers does not change.

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  // Problems the code handles itself (a photo that could not be deleted, a phone that was skipped…) are logged as "[part] what happened": keep those too.
  const { watchLog } = await import("./lib/errorWatch.js");
  watchLog();
}

export async function onRequestError(err, request, context) {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { recordError } = await import("./lib/errorLog.js");
  const { appOf } = await import("./lib/errorLogCore.js");
  const app = appOf(request?.path);
  await recordError({ kind: app === "job" ? "job" : "server", app, where: context?.routePath || request?.path, message: err?.message || String(err), stack: err?.stack });
}
