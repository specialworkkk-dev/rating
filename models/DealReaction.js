import mongoose from "mongoose";

// One customer reaction to ONE product in the "Nearby Deals" app: a like (saved), a share, a click (opened it) or directions (opened the map from it).
// `_id` makes each person count once: "<dealId>:like:<who>" (until they un-like) or "<dealId>:<click|share|directions>:<day>:<who>"
// (once per person per day). `who` is a keyed hash, never the raw id. The record has no personal data.
// It is deleted the moment the owner removes the product, and by itself a month after the product ends (purgeAt).
const DealReactionSchema = new mongoose.Schema(
  {
    _id: String,
    dealId: { type: mongoose.Schema.Types.ObjectId, required: true },
    shopId: { type: mongoose.Schema.Types.ObjectId, required: true },
    kind: { type: String, required: true }, // like | share | click | directions
    day: String, // YYYY-MM-DD (India); not for a like
    createdAt: { type: Date, default: Date.now },
    purgeAt: Date,
  },
  { versionKey: false }
);

DealReactionSchema.index({ dealId: 1, kind: 1 }); // the owner's per-product counts, and deleting a product's records
DealReactionSchema.index({ shopId: 1, kind: 1 }); // the admin's total per shop, and deleting a shop's records
DealReactionSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.DealReaction || mongoose.model("DealReaction", DealReactionSchema);
