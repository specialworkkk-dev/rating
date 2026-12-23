import { bad, readJson } from "@/lib/http";
import { cleanPhone } from "@/lib/phone";
import { requireApiPerm } from "@/lib/session";
import { saveSupportPhone } from "@/lib/supportPhone";

/** Admin: the phone shops call or WhatsApp to renew. Body: { phone } ("" removes it). */
export async function PATCH(req) {
  const { user, error } = await requireApiPerm("settings");
  if (error) return error;
  const { phone } = await readJson(req);
  if (typeof phone !== "string") return bad("Enter a phone number");
  const c = cleanPhone(phone);
  if (c.error) return bad(c.error);
  await saveSupportPhone(c.value, user.email);
  return Response.json({ ok: true, phone: c.value });
}
