import mongoose from "mongoose";

// The optional "Shop page" add-on: a mini website (about, hours) and a digital
// menu for one shop. One document per shop, saved whole by the owner's editor.
const ItemSchema = new mongoose.Schema(
  {
    id: String,
    name: String,
    price: String, // free text so "₹120", "120/180" and "Market price" all work
    desc: String,
    veg: String, // "veg" | "nonveg" | ""
    soldOutOn: String, // "YYYY-MM-DD" (India): hidden from customers that day only
  },
  { _id: false }
);
const SectionSchema = new mongoose.Schema({ id: String, name: String, items: [ItemSchema] }, { _id: false });
const HourSchema = new mongoose.Schema({ open: String, close: String, closed: Boolean }, { _id: false });

const ShopPageSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: "Shop", required: true, unique: true },
    published: { type: Boolean, default: false }, // the mini website
    menuPublished: { type: Boolean, default: false },
    tagline: String,
    about: String,
    address: String,
    accent: { type: String, default: "amber" },
    showWhatsApp: { type: Boolean, default: true },
    hours: [HourSchema], // Monday..Sunday
    sections: [SectionSchema],
  },
  { versionKey: false, timestamps: true }
);

export default mongoose.models.ShopPage || mongoose.model("ShopPage", ShopPageSchema);
