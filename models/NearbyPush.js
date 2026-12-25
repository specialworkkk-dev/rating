import mongoose from "mongoose";

// A customer's phone that asked for Nearby Deals notifications. No name, no phone number, no login: just the phone's push address,
// the kinds of deal it wants, and a rough position (3 decimals, about 100 m) so "near you" is true. `_id` is a hash of the address.
const NearbyPushSchema = new mongoose.Schema(
  {
    _id: String,
    endpoint: { type: String, required: true },
    keys: { p256dh: { type: String, required: true }, auth: { type: String, required: true } },
    topics: [String], // see lib/nearbyPushCore.js PUSH_TOPICS; may be empty (only "Remind me" reminders)
    lang: { type: String, default: "en" },
    loc: { lat: Number, lng: Number },
    locAt: Date, // when the position was last refreshed (the app sends it each time it opens with a position)
    day: String, // the India day `done` and `sent` are about
    done: [String], // "<day>:<slot>" of the slots already handled today (sent, or nothing fitted)
    sent: { type: Number, default: 0 }, // notifications sent on `day`
    fails: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
    purgeAt: Date, // forgotten after ~4 months without the app being opened
  },
  { versionKey: false }
);

NearbyPushSchema.index({ topics: 1, locAt: -1 });
NearbyPushSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.NearbyPush || mongoose.model("NearbyPush", NearbyPushSchema);
