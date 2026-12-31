import mongoose from "mongoose";

// One paid boost: a shop pays to be shown first in the Nearby Deals list ("featured") or to put its own picture on the home banner ("banner").
// Days are India-time "YYYY-MM-DD" (both inclusive). The admin sets prices and approves (Admin → Deals → Boost).
const BoostSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: "Shop", required: true },
    shopName: String,
    shopSlug: String,
    type: { type: String, enum: ["featured", "banner"], required: true },
    areaId: String,
    areaLabel: String,
    areaKm: Number, // missing = the whole app
    lat: Number, // the shop's place when it was booked (the centre of the area)
    lng: Number,
    days: { type: Number, required: true },
    startsOn: { type: String, required: true },
    endsOn: { type: String, required: true },
    listPrice: Number,
    price: { type: Number, required: true },
    discountPct: Number,
    usedFree: { type: Boolean, default: false },
    freeBack: Boolean, // nobody checked the request in time: the free boost went back to the shop
    status: { type: String, enum: ["requested", "approved", "paid", "rejected", "cancelled"], default: "requested" },
    image: String, // banner only: the owner's uploaded picture
    campaignId: mongoose.Schema.Types.ObjectId, // banner only: the running campaign made when it was paid
    note: String, // the owner's note
    adminNote: String, // why it was not accepted
    payRef: String, // the payment's reference (UTR) the admin typed
    refundDue: Number, // a started boost the admin took off: rupees to give back for the unused days (the app moves no money)
    usedDays: Number,
    approvedAt: Date,
    approvedBy: String,
    paidAt: Date,
    paidBy: String,
    shopGone: Boolean, // the shop was deleted: only the kind, the days and the money are kept, for the totals
    endedAt: Date, // when it was rejected or cancelled
  },
  { timestamps: true, versionKey: false }
);

BoostSchema.index({ shopId: 1, createdAt: -1 });
BoostSchema.index({ status: 1, type: 1, endsOn: 1 });

export default mongoose.models.Boost || mongoose.model("Boost", BoostSchema);
