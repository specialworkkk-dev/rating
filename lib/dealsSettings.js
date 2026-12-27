import { connectDB } from "@/lib/db";
import AppSetting from "@/models/AppSetting";

/** The rules shared by all shops (Admin → Deals). A shop can have its own; see rulesFor(). Blank = the default (60 days, free). */
export async function getDealsSettings() {
  await connectDB();
  const doc = await AppSetting.findById("deals").select("dealsMaxDays dealsPrice dealsSlotsOn dealsSlots dealsChangedAt dealsChangedBy").lean();
  return { maxDays: doc?.dealsMaxDays ?? null, price: doc?.dealsPrice ?? null, slotsOn: Boolean(doc?.dealsSlotsOn), slots: doc?.dealsSlots ?? null, at: doc?.dealsChangedAt ? doc.dealsChangedAt.toISOString() : null, by: doc?.dealsChangedBy || null };
}

export async function saveDealsSettings({ maxDays, price }, by) {
  await connectDB();
  const set = { dealsChangedAt: new Date(), dealsChangedBy: by };
  const unset = {};
  if (maxDays == null) unset.dealsMaxDays = ""; else set.dealsMaxDays = maxDays;
  if (price == null) unset.dealsPrice = ""; else set.dealsPrice = price;
  await AppSetting.updateOne({ _id: "deals" }, Object.keys(unset).length ? { $set: set, $unset: unset } : { $set: set }, { upsert: true });
}

/** The admin's photo-slot switch and shared number: { on?, slots? } (only what is given changes; slots null = the default of 50). */
export async function savePhotoSlotSettings({ on, slots }, by) {
  await connectDB();
  const set = { dealsChangedAt: new Date(), dealsChangedBy: by };
  const unset = {};
  if (typeof on === "boolean") set.dealsSlotsOn = on;
  if (slots === null) unset.dealsSlots = "";
  else if (Number.isInteger(slots)) set.dealsSlots = slots;
  await AppSetting.updateOne({ _id: "deals" }, Object.keys(unset).length ? { $set: set, $unset: unset } : { $set: set }, { upsert: true });
}
