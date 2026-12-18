/**
 * The JSON body as a plain object. Anything else (bad JSON, `null`, a number,
 * a list) becomes {}, so a route can read body.x without crashing on it.
 */
export async function readJson(req) {
  try {
    const body = await req.json();
    return body && typeof body === "object" && !Array.isArray(body) ? body : {};
  } catch {
    return {};
  }
}

export function bad(message, status = 400) {
  return Response.json({ error: message }, { status });
}

/** Trim a user-supplied string and cap its length; returns "" for non-strings. */
export function clean(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}
