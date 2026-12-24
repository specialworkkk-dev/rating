import mongoose from "mongoose";

// How often one banner was seen and tapped on one day (India). `_id` is "<campaignId>:<day>". Each person counts once per day per kind.
const AdStatSchema = new mongoose.Schema(
  {
    _id: String,
    adId: { type: mongoose.Schema.Types.ObjectId, required: true },
    day: { type: String, required: true },
    views: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },
  },
  { versionKey: false }
);

AdStatSchema.index({ adId: 1, day: -1 });

export default mongoose.models.AdStat || mongoose.model("AdStat", AdStatSchema);
