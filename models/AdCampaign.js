import mongoose from "mongoose";

// One paid advertisement banner in the Nearby Deals app. Set up by the admin (Admin → Deals → Ads).
// Pictures are addresses on our own image storage; `startsOn`/`endsOn` are India-time days ("YYYY-MM-DD", both inclusive).
const AdCampaignSchema = new mongoose.Schema(
  {
    title: { type: String, required: true }, // internal name
    advertiser: { type: String, required: true }, // also the picture's description for screen readers
    image: { type: String, required: true },
    imageHi: String, // optional pictures in Hindi / Gujarati (English is used when missing)
    imageGu: String,
    target: {
      kind: { type: String, enum: ["shop", "call", "whatsapp", "link"], required: true },
      value: { type: String, required: true },
      text: String, // WhatsApp: the ready-typed message
    },
    startsOn: { type: String, required: true },
    endsOn: { type: String, required: true },
    area: { lat: Number, lng: Number, km: Number }, // only for customers whose phone is inside this circle
    paused: { type: Boolean, default: false },
    pauses: { type: [{ _id: false, from: String, to: { type: String, default: null } }], default: undefined }, // a banner bought through Boost: the days it was paused (to: null = still), given back in the money-back calculator
    order: { type: Number, default: 0 },
    price: Number, // what the advertiser pays (₹), for the admin's own records
    paid: { type: Boolean, default: false },
    createdBy: String,
    boostId: mongoose.Schema.Types.ObjectId, // made by a paid Boost (the owner bought this banner)
  },
  { timestamps: true, versionKey: false }
);

AdCampaignSchema.index({ endsOn: 1, startsOn: 1 });

export default mongoose.models.AdCampaign || mongoose.model("AdCampaign", AdCampaignSchema);
