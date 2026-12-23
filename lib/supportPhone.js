import { revalidateTag, unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import AppSetting from "@/models/AppSetting";

// The number shops call or WhatsApp to renew, set by the admin. Read often (every page of a shop whose plan is ending),
// so it is kept for a few minutes and refreshed the moment the admin changes it.
const TAG = "support-phone";

const load = unstable_cache(
  async () => {
    await connectDB();
    const d = await AppSetting.findById("support").select("supportPhone supportChangedAt supportChangedBy").lean();
    return { phone: d?.supportPhone || "", at: d?.supportChangedAt ? d.supportChangedAt.toISOString() : null, by: d?.supportChangedBy || null };
  },
  ["support-phone"],
  { tags: [TAG], revalidate: 300 }
);

/** { phone, at, by } (phone "" until the admin sets it). */
export const getSupportInfo = () => load();
export const getSupportPhone = async () => (await load()).phone;

/** `phone` is already tidied (see cleanPhone); "" clears it. */
export async function saveSupportPhone(phone, by) {
  await connectDB();
  await AppSetting.updateOne({ _id: "support" }, { $set: { supportPhone: phone, supportChangedAt: new Date(), supportChangedBy: by } }, { upsert: true });
  try {
    revalidateTag(TAG, { expire: 0 });
  } catch {}
}
