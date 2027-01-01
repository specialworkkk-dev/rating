import mongoose from "mongoose";

// One payment of a shop on a fixed monthly price (lari wala), written when the admin presses "Mark paid" (Admin → Deals → Payments).
// The money itself is collected outside the app.
const ShopPaymentSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, required: true },
    shopName: String,
    kind: { type: String, enum: ["month", "part", "return"], default: "month" }, // a month; the used days of a shop that was stopped; money given back
    amount: { type: Number, required: true }, // rupees
    on: { type: String, required: true }, // the India day it was marked, "YYYY-MM-DD"
    from: String, // the days it is for: from this day...
    to: String, // ...to the next due date (that day is not included)
    months: Number, // how many months it counts for (none: one)
    days: Number, // only when the admin chose the days: how many
    was: String, // the due date before it, to put back when the payment is removed
    prev: mongoose.Schema.Types.ObjectId, // the payment before it, when that one reached up to `was`
    by: String, // who pressed the button
    shopGone: Boolean, // the shop was deleted: only the money is kept
    before: Number, // (deleted shop) the months it had paid before payments were recorded
  },
  { versionKey: false, timestamps: { createdAt: true, updatedAt: false } }
);

ShopPaymentSchema.index({ shopId: 1, on: 1 });
ShopPaymentSchema.index({ on: -1 });

export default mongoose.models.ShopPayment || mongoose.model("ShopPayment", ShopPaymentSchema);
