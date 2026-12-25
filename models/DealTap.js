import mongoose from "mongoose";

// One customer tap on a shop in the "Nearby Deals" app, counted once per person per day per kind
// (open the shop, directions, call). `_id` is "<shopId>:<day>:<kind>:<who>"; who is a keyed hash, never the raw id.
const DealTapSchema = new mongoose.Schema(
  {
    _id: String,
    shopId: { type: mongoose.Schema.Types.ObjectId, required: true },
    day: { type: String, required: true }, // YYYY-MM-DD (India)
    kind: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
    purgeAt: Date,
  },
  { versionKey: false }
);

DealTapSchema.index({ shopId: 1, day: 1, kind: 1 });
// day first, then kind and shop: reports that count a period's taps (admin graphs, "people asked for directions today") are answered from the index alone.
DealTapSchema.index({ day: 1, kind: 1, shopId: 1 });
DealTapSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.DealTap || mongoose.model("DealTap", DealTapSchema);
