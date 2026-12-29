import mongoose from "mongoose";

// What customers did in the app on one day, as plain totals by code (lib/insightsCore.js): no person, no device.
// `_id` is the India day "YYYY-MM-DD". One small document a day.
const NearbyDaySchema = new mongoose.Schema(
  {
    _id: String,
    n: { type: mongoose.Schema.Types.Mixed, default: {} }, // { code: phones that did it that day }
    purgeAt: Date,
  },
  { versionKey: false, minimize: false }
);

NearbyDaySchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.NearbyDay || mongoose.model("NearbyDay", NearbyDaySchema);
