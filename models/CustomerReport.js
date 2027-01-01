import mongoose from "mongoose";

// "Something is wrong" from the customer app: one row per shop, product and problem (Admin → Deals → Customer reports), not one per customer.
// It never holds who said it. `_id`: "<shop>:<product or ->:<problem>" (lib/reportCore.js).
const CustomerReportSchema = new mongoose.Schema(
  {
    _id: String,
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: "Shop", required: true },
    dealId: mongoose.Schema.Types.ObjectId, // only for a wrong price or a product that is not there
    kind: { type: String, required: true }, // REPORT_KINDS
    name: String, // the product as it was when this was last said, so the admin sees what the customer saw
    newPrice: Number,
    oldPrice: Number,
    count: { type: Number, default: 0 }, // customers since it was last solved
    firstAt: Date,
    lastAt: Date,
    solvedAt: Date,
    solvedBy: String,
    again: Boolean, // said again after it was marked as solved
    purgeAt: Date, // 60 days after it was last said
  },
  { versionKey: false }
);

CustomerReportSchema.index({ shopId: 1 });
CustomerReportSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.CustomerReport || mongoose.model("CustomerReport", CustomerReportSchema);
