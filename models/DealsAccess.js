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
    showCount: { type: Boolean, default: false }, // the owner sees how many ratings came in, with the average and the star split (numbers only, no graph)
    showMessages: { type: Boolean, default: false }, // the owner sees the messages customers wrote (feedback after a 1–3 star rating)
    helpPhone: { type: String, trim: true }, // the admin's number shown on the sign-in box after 5 wrong passwords, so the owner can ask for a new one
    qrPage: { type: Boolean, default: false }, // the admin lets this owner also see the rating-QR poster page (off: products only)
    shopPoster: { type: Boolean, default: false }, // the admin lets this owner make the "Special offer" poster that sends customers to the shop in the Nearby Deals app
    newScreen: { type: Boolean, default: false }, // the admin tries the new lari screen (products first, Keep all, default category, location help) on this vendor only
    appAt: Date, // the last time it was opened from the app on their phone's home screen (none: not installed yet)
    lastSeenAt: Date, // the last time this vendor opened their page (written at most every 6 hours), so the admin can see who stopped using it
  },
  { versionKey: false }
);

export default mongoose.models.DealsAccess || mongoose.model("DealsAccess", DealsAccessSchema);
