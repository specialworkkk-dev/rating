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
    soldOn: { type: String, maxlength: 10 }, // the day ("YYYY-MM-DD", India) the owner marked it sold out: it counts for that day only (lib/todayCore.js)
    hidden: { type: Boolean, default: false }, // the admin can hide a product
    createdAt: { type: Date, default: Date.now },
    purgeAt: Date, // deleted automatically a month after it ends
    requestId: { type: String, maxlength: 40 }, // the owner's "add" tap, so the same tap sent twice makes one product
  },
  { versionKey: false }
);

DealSchema.index({ shopId: 1, endsAt: -1 });
DealSchema.index({ endsAt: 1, hidden: 1 });
// For the customers' search with very many products (nothing needs them: with few products the database simply reads those).
DealSchema.index({ name: 1, endsAt: 1, hidden: 1, shopId: 1 }); // which shops have a product with this word: answered from the index alone
DealSchema.index({ category: 1, endsAt: 1, hidden: 1, newPrice: 1, shopId: 1 }); // the same for a type and a price
DealSchema.index({ createdAt: -1 }); // the newest products (the city-wide list)
DealSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.Deal || mongoose.model("Deal", DealSchema);
