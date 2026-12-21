import mongoose from "mongoose";

// How many people reached a shop's offers page from Instagram, Facebook or
// WhatsApp (the link the owner put in their bio or caption), and how many of
// them followed. Just counts per shop, per day, per source: no person is stored.
const LinkStatSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: "Shop", required: true },
    day: { type: String, required: true }, // "2026-12-13", India time
    source: { type: String, required: true }, // instagram | facebook | whatsapp | card
    visits: { type: Number, default: 0 },
    signups: { type: Number, default: 0 },
  },
  { versionKey: false }
);

LinkStatSchema.index({ shopId: 1, day: 1, source: 1 }, { unique: true });
LinkStatSchema.index({ day: 1 }); // for the yearly clean-up

export default mongoose.models.LinkStat || mongoose.model("LinkStat", LinkStatSchema);
