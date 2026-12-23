import mongoose from "mongoose";

// "Products only" access for a shop that has no owner login (for example a shop that isn't on Google):
// the admin sets one password, the owner opens /deals/<shop> and types it. Kept apart from Shop so the
// password hash can never travel with a shop record.
const DealsAccessSchema = new mongoose.Schema(
  {
    _id: { type: mongoose.Schema.Types.ObjectId, ref: "Shop" }, // the shop
    on: { type: Boolean, default: false },
    hash: String, // bcrypt
    ver: { type: Number, default: 0 }, // changes whenever the password changes or access is switched off: signs everyone out
    setAt: Date,
    showCount: { type: Boolean, default: false }, // on the QR page the owner also sees how many ratings came in (numbers only)
    qrPage: { type: Boolean, default: false }, // the admin lets this owner also see the rating-QR poster page (off: products only)
  },
  { versionKey: false }
);

export default mongoose.models.DealsAccess || mongoose.model("DealsAccess", DealsAccessSchema);
