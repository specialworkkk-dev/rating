import mongoose from "mongoose";

// One product a shop has on discount (shown in the "Nearby Deals" consumer app).
const DealSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: "Shop", required: true },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    imageUrl: String, // the shop's own uploaded photo (deals/<shopId>/...)
    oldPrice: Number,
    newPrice: Number,
    percent: Number,
    category: { type: String, maxlength: 20 }, // optional: food, fashion... (lib/dealsCore.js DEAL_CATEGORIES)
    endsAt: { type: Date, required: true }, // last moment of the last day (India)
    hidden: { type: Boolean, default: false }, // the admin can hide a product
    createdAt: { type: Date, default: Date.now },
    purgeAt: Date, // deleted automatically a month after it ends
    requestId: { type: String, maxlength: 40 }, // the owner's "add" tap, so the same tap sent twice makes one product
  },
  { versionKey: false }
);

DealSchema.index({ shopId: 1, endsAt: -1 });
DealSchema.index({ endsAt: 1, hidden: 1 });
DealSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.Deal || mongoose.model("Deal", DealSchema);
