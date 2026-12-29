import mongoose from "mongoose";

// One document per (key, time window). MongoDB deletes it automatically after
// the window ends (TTL index), so the collection stays tiny.
const RateLimitSchema = new mongoose.Schema(
  {
    _id: String,
    count: { type: Number, default: 0 },
    seen: { type: [String], default: undefined }, // only for the Nearby Deals banners: which ones this phone was counted for in this window
    until: Date, // only for the products-only sign-in: the box is locked until this moment (see lib/dealsLockout.js)
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { versionKey: false }
);

export default mongoose.models.RateLimit || mongoose.model("RateLimit", RateLimitSchema);
