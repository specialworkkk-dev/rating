import mongoose from "mongoose";

// One document per device that answered the RBT coin page ("Join" / "Not now").
// `who` is a keyed hash of the IP and the device id the page made up, so no
// email, wallet or raw IP is ever stored. A new answer replaces the old one.
const CoinInterestSchema = new mongoose.Schema(
  {
    who: { type: String, required: true, unique: true },
    choice: { type: String, enum: ["join", "not_join"], required: true },
    name: { type: String, maxlength: 40 },
    telegramClicks: { type: Number, default: 0 },
  },
  { versionKey: false, timestamps: true }
);

CoinInterestSchema.index({ createdAt: -1 });

export default mongoose.models.CoinInterest || mongoose.model("CoinInterest", CoinInterestSchema);
