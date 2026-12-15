import mongoose from "mongoose";

// One customer's spin on a shop's "Spin & Win" offer. One per person per offer.
// `who` is a keyed hash of how they joined (phone or browser), never the raw value.
const WheelSpinSchema = new mongoose.Schema(
  {
    offerId: { type: mongoose.Schema.Types.ObjectId, ref: "Offer", required: true },
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: "Shop", required: true },
    who: { type: String, required: true },
    prizeId: String,
    label: String, // the prize as it read when won
    code: { type: String, required: true }, // shown to the customer, checked by the owner
    createdAt: { type: Date, default: Date.now },
    expiresAt: Date, // last moment to use it
    redeemedAt: Date,
    purgeAt: Date, // the record is deleted automatically a month after it expires
  },
  { versionKey: false }
);

WheelSpinSchema.index({ offerId: 1, who: 1 }, { unique: true });
WheelSpinSchema.index({ code: 1 }, { unique: true });
WheelSpinSchema.index({ shopId: 1, offerId: 1 });
WheelSpinSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.WheelSpin || mongoose.model("WheelSpin", WheelSpinSchema);
