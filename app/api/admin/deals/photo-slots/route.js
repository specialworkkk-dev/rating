import { bad, readJson } from "@/lib/http";
import { savePhotoSlotSettings } from "@/lib/dealsSettings";
import { cleanSlots, SLOTS_MAX } from "@/lib/photoSlotsCore";
import { requireApiPerm } from "@/lib/session";

/** The photo-slot switch and the shared number. Body: { on?: boolean, slots?: number | "" } (blank = the default, 50). Off until the admin turns it on. */
export async function PUT(req) {
  const { user, error } = await requireApiPerm("deals");
  if (error) return error;
  const body = await readJson(req);
  const patch = {};
  if ("on" in body) {
    if (typeof body.on !== "boolean") return bad("on is true or false");
    patch.on = body.on;
  }
  if ("slots" in body) {
    const n = cleanSlots(body.slots);
    if (n === undefined) return bad(`Photo slots is a whole number from 1 to ${SLOTS_MAX}, or leave it blank for 50`);
    patch.slots = n;
  }
  if (!Object.keys(patch).length) return bad("Nothing to change");
  await savePhotoSlotSettings(patch, user.email || "admin");
  return Response.json({ ok: true, ...(patch.on !== undefined ? { on: patch.on } : {}), ...(patch.slots !== undefined ? { slots: patch.slots } : {}) });
}
