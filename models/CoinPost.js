import mongoose from "mongoose";

// One update the admin posts on the public RBT coin page: news, an event
// (with a date, shown with a countdown) or a one-line banner. Plain text only.
const CoinPostSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: ["news", "event", "banner"], required: true },
    title: { type: String, required: true, maxlength: 100 },
    text: { type: String, maxlength: 300 },
    link: { type: String, maxlength: 200 }, // https only
    imageUrl: { type: String, maxlength: 300 }, // https only
    startsAt: Date, // events only
    publishAt: { type: Date, default: Date.now },
    pinned: { type: Boolean, default: false },
    hidden: { type: Boolean, default: false },
    by: String,
  },
  { versionKey: false, timestamps: true }
);

CoinPostSchema.index({ hidden: 1, publishAt: -1 });

export default mongoose.models.CoinPost || mongoose.model("CoinPost", CoinPostSchema);
