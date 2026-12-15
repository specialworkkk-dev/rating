import mongoose from "mongoose";

// Optional "Spin & Win" on an offer (premium add-on, chosen offer by offer).
const PrizeSchema = new mongoose.Schema({ id: String, label: String, stock: Number, total: Number }, { _id: false });
const WheelConfigSchema = new mongoose.Schema({ enabled: Boolean, useDays: Number, codeMode: String, ownCode: String, prizes: [PrizeSchema] }, { _id: false });

// One offer a shop sent to its followers, with its delivery numbers.
const OfferSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: "Shop", required: true },
    text: { type: String, required: true, trim: true, maxlength: 200 },
    endsAt: Date, // optional "valid till"
    sentAt: { type: Date, default: Date.now },
    followers: { type: Number, default: 0 }, // followers when it was sent
    sentTo: { type: Number, default: 0 }, // accepted by the push services
    removed: { type: Number, default: 0 }, // no longer following (deleted automatically)
    failed: { type: Number, default: 0 }, // temporary errors
    imageUrl: String, // optional photo (Cloudflare R2), shown in the notification and on the offer page
    linkUrl: String, // optional Instagram/Facebook link for this offer (e.g. a reel), shown as a button on the offer page
    code: { type: String, trim: true, maxlength: 20 }, // shown to customers: "Show this at the counter"
    redeemed: { type: Number, default: 0 }, // tapped "+1 used" at the counter
    wheel: WheelConfigSchema, // only on offers where the owner added Spin & Win
  },
  { versionKey: false }
);

OfferSchema.index({ shopId: 1, sentAt: -1 });

export default mongoose.models.Offer || mongoose.model("Offer", OfferSchema);
