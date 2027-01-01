import mongoose from "mongoose";

// One record for every product a shop has listed in Nearby Deals, kept after the product is removed or ends:
// it is what the monthly bill is worked out from. The first record's _id is the same as the product's (Deal) id. A later record
// for the same product (put back after it ended, or extended after a price change) has its own _id and carries `dealId`.
// Days are India calendar days written "YYYY-MM-DD".
const DealListingSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: "Shop", required: true },
    name: { type: String, maxlength: 60 },
    category: { type: String, maxlength: 20 }, // as it was when listed (for Trending, once the product is gone; older records have none)
    dealId: { type: mongoose.Schema.Types.ObjectId }, // only on the later records of a product
    price: { type: Number, required: true, min: 0 }, // rupees per product per day, as it was when the product was listed
    from: { type: String, required: true }, // the day it was listed (this day counts)
    to: { type: String, required: true }, // the last day it is shown: the owner's last day, or the day it was removed
    // Days the admin hid it are not charged. `from` is the day after it was hidden, `to` the day before it was shown again (null = still hidden).
    hides: [{ _id: false, from: String, to: { type: String, default: null } }],
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

DealListingSchema.index({ shopId: 1, from: 1 });
DealListingSchema.index({ from: 1, to: 1 });
DealListingSchema.index({ dealId: 1 }, { sparse: true });

export default mongoose.models.DealListing || mongoose.model("DealListing", DealListingSchema);
