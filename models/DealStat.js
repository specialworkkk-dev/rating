import mongoose from "mongoose";

// What customers did with one product on one day, as plain counts: no person, no device, nothing that identifies anyone.
// It feeds the admin's "Trending" page, and stays after the owner removes the product (the per-person records do not).
// `_id` is "<dealId>:<day>". Days are India calendar days "YYYY-MM-DD".
const DealStatSchema = new mongoose.Schema(
  {
    _id: String,
    dealId: { type: mongoose.Schema.Types.ObjectId, required: true },
    shopId: { type: mongoose.Schema.Types.ObjectId, required: true },
    day: { type: String, required: true },
    name: { type: String, maxlength: 60 }, // as it was, so a removed product can still be named
    likes: { type: Number, default: 0 }, // likes given that day
    unlikes: { type: Number, default: 0 }, // likes taken back that day (the past days are never changed)
    shares: { type: Number, default: 0 },
    directions: { type: Number, default: 0 }, // people who opened the map to the shop from this product (counted since 31 December 2026)
    purgeAt: Date,
    batch: String, // the last group of waiting counts added here, so a group saved twice adds up once (lib/countSave.js)
  },
  { versionKey: false }
);

DealStatSchema.index({ day: 1, dealId: 1 });
DealStatSchema.index({ dealId: 1, day: 1 });
DealStatSchema.index({ shopId: 1 });
DealStatSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.DealStat || mongoose.model("DealStat", DealStatSchema);
