import mongoose from "mongoose";

// One customer phone that opened the Nearby Deals app on one day (so the admin can see how many customers there are and how much of the
// hosting allowance they use). When the day is over its total is written down and the records are deleted (lib/visits.js). `_id` is "<day>:<keyed hash of the app's random id>"; the hash cannot be turned back into the id.
const DealVisitSchema = new mongoose.Schema(
  {
    _id: String,
    day: { type: String, required: true }, // YYYY-MM-DD (India)
    createdAt: { type: Date, default: Date.now },
    purgeAt: Date,
  },
  { versionKey: false }
);

DealVisitSchema.index({ day: 1 });
DealVisitSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.DealVisit || mongoose.model("DealVisit", DealVisitSchema);
