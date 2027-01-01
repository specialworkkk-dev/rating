import mongoose from "mongoose";

const ShopSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    },
    logoUrl: String,
    googlePlaceId: { type: String, trim: true },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    alertEmail: { type: String, lowercase: true, trim: true },
    // Who the admin calls about this shop (seen only by the admin).
    contactName: { type: String, trim: true },
    contactPhone: { type: String, trim: true },
    contactPhone2: { type: String, trim: true },
    contactNotes: { type: String, trim: true },
    // Shown to customers on offer pages ("📞 Call shop"). Optional.
    publicPhone: { type: String, trim: true },
    // Shown on offer pages as "Follow us on Instagram / Facebook". Optional; validated in lib/socialLinks.js.
    instagramUrl: { type: String, trim: true },
    facebookUrl: { type: String, trim: true },
    // Optional "link card": the share link /r/<slug>/card shows as a picture card in WhatsApp / Telegram.
    // Off unless the owner switches it on. Validated in lib/linkCardCore.js.
    linkCard: {
      on: { type: Boolean, default: false },
      target: { type: String, enum: ["offers", "shop"], default: "offers" },
      style: { type: String, default: "sunset" },
      line: { type: String, default: "" },
    },
    status: { type: String, enum: ["trial", "active", "paused"], default: "trial" },
    trialEndsAt: Date,
    paidUntil: Date,
    closingReportAt: Date, // the admin downloaded the closing report (needed before the shop can be deleted)
    plan: { type: String, enum: ["basic", "premium"], default: "basic" },
    // What this shop pays per month, in rupees. Set per shop by the admin.
    monthlyPrice: { type: Number, default: 499, min: 0, max: 1_000_000 },
    // Offers (premium): send offers to followers' phones. Its own price,
    // added to monthlyPrice, and a monthly sending limit. Set by the admin.
    offersEnabled: { type: Boolean, default: false },
    // Extra premium add-ons (lib/addons.js). All off until the admin switches them on.
    shopPageEnabled: { type: Boolean, default: false }, // menu page + mini website
    shopPagePrice: { type: Number, default: 149, min: 0, max: 1_000_000 },
    wheelEnabled: { type: Boolean, default: false }, // Spin & Win on offers
    wheelPrice: { type: Number, default: 99, min: 0, max: 1_000_000 },
    packs: { type: [String], default: [] }, // template packs the shop has
    packsPrice: { type: Number, min: 0, max: 1_000_000 }, // the admin's own monthly figure for the packs (else list prices)
    // "Nearby Deals": how many products on discount this shop may list (the admin decides; 0 = not allowed),
    // and where the shop is, so customers can find the nearest ones.
    dealsLimit: { type: Number, default: 0, min: 0, max: 50 },
    // Nearby Deals: this shop's own rules. Missing = use the shared ones (Admin → Deals).
    dealsMaxDays: { type: Number, min: 1, max: 60 }, // a product stays listed for at most this many days
    // Admin switches (off by default): print the "Nearby Deals" badge above the QR on this shop's rating poster / its Nearby Deals poster.
    // Boost (paid placement in the Nearby Deals app): the admin decides which shops see the Boost page. Off by default.
    boostOn: { type: Boolean, default: false },
    boostDiscountPct: { type: Number, min: 0, max: 100 }, // this shop pays this much less than the list price
    boostFree: { type: Number, min: 0, max: 1000 }, // free boosts the admin gave this shop (each one is used by one booking)
    brandRatingPoster: { type: Boolean, default: false },
    brandNearbyPoster: { type: Boolean, default: false },
    dealsPrice: { type: Number, min: 0, max: 1000 }, // rupees per product per day
    // Lari wala only: one fixed advertising price per month the admin decided, and when the next payment is due ("YYYY-MM-DD").
    // When set, the owner sees just this amount and date; the per-product, per-day price is not shown or charged.
    dealsFee: { type: Number, min: 1, max: 1_000_000 },
    dealsDue: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
    // What the admin's Deals → Billing keeps about that price (lib/feeDesk.js).
    dealsLastPay: { type: new mongoose.Schema({ id: mongoose.Schema.Types.ObjectId, amount: Number, on: String, from: String, to: String, was: String, by: String, months: Number, days: Number, prev: mongoose.Schema.Types.ObjectId }, { _id: false }), default: undefined }, // the last payment; the full list is in ShopPayment
    dealsStop: { type: new mongoose.Schema({ settled: String, amount: Number, payId: mongoose.Schema.Types.ObjectId }, { _id: false }), default: undefined }, // a stopped shop whose money is settled: "returned" (left-over money given back) or "paid" (it paid the used days)
    dealsPaidBefore: { type: Number, min: 0, max: 120 }, // months it had paid before payments were recorded (typed by the admin)
    dealsVegShop: { type: Boolean, default: false }, // admin switch (off by default): the shop sells vegetables / fruit, so its products without a type count for the morning vegetable notification
    dealsPhotoSlots: { type: Number, min: 1, max: 500 }, // how many product photos this shop may store at once (blank = the shared number); only used while the admin has photo slots switched on
    dealsPhoto: { type: String, maxlength: 400 }, // photo of the shop front (so customers know which shop to enter); set by the owner
    dealsCat: { type: String, maxlength: 20 }, // lari wala only: the category most of this shop's products belong to (set by the admin; pre-selected when the owner adds a product)
    dealsLandmark: { type: String, maxlength: 200 }, // one short line to find the shop ("next to the blue temple gate"); set by the owner, shown in the walk preview
    dealsEntrance: { type: String, maxlength: 400 }, // a second, small photo of the entrance / lane; set by the owner, shown in the walk preview
    dealsGuideHidden: { type: Boolean, default: false }, // admin: hide this shop's landmark line and entrance photo from customers
    dealsHours: { open: String, close: String, closedDay: Number }, // optional opening hours ("HH:MM", India time) shown in the Nearby Deals app; closedDay 0 = Sunday
    dealsLocation: { lat: Number, lng: Number, area: { type: String, maxlength: 60 }, address: { type: String, maxlength: 160 }, hereAt: Date, areaCheck: Boolean }, // hereAt: when a lari owner last tapped "I am here today"; areaCheck: that was at a new place, and the owner has not said yet whether the area and address still fit. Both are part of the place, so a place set in any other way comes without them
    // Admin switch: this shop's rating QR is signed (lib/shopQr.js): only ratings that start from the printed QR count
    // toward the RBT burn. For shops without a Google listing a lower daily burn limit applies. Off unless the admin turns it on.
    qrSigned: { type: Boolean, default: false },
    qrVersion: { type: Number, default: 1, min: 1, max: 9999 }, // +1 = a new QR; earlier prints stop counting
    // Admin switch: banners made in the offer editor leave out the small "Made with Review Booster" line.
    hideBannerBrand: { type: Boolean, default: false },
    offersPrice: { type: Number, default: 199, min: 0, max: 1_000_000 },
    offersMonthlyLimit: { type: Number, default: 8, min: 1, max: 100 },
    // When the owner agreed to the fair-review rules (Google policy), and how:
    // in their dashboard ("owner") or in person when the admin set them up ("admin").
    rulesAcceptedAt: Date,
    rulesAcceptedVia: { type: String, enum: ["owner", "admin"] },
    // The Terms of Service version the owner agreed to (see lib/legal.js), and when.
    termsVersion: Number,
    termsAcceptedAt: Date,
    // RBT hold-to-discount (lib/holdDiscount.js). The wallet is linked by a signed
    // message; the balance and discount are a snapshot refreshed daily and on request.
    // One wallet can be linked to one shop only (unique index below).
    tokenWallet: { type: String, lowercase: true, trim: true },
    tokenWalletLinkedAt: Date,
    tokenBalance: Number,
    tokenDiscountPct: { type: Number, default: 0, min: 0, max: 50 },
    tokenCheckedAt: Date,
    // A pending signing request (one at a time, expires in 10 minutes).
    walletChallenge: { nonce: String, address: String, issuedAt: Date },
    // When the shop was last paused, for the "delete within 90 days" reminder.
    pausedAt: Date,
    pausedFrom: String, // "trial" or "active": what it was when it was paused
    // The days this shop was off, India days "YYYY-MM-DD": not charged per product, and lost for a paid boost (lib/offDaysCore.js).
    offDays: { type: [{ _id: false, from: String, to: String }], default: undefined }, // times that are over
    shownOn: String, // the last day the admin changed the plan while the shop was on: it can't have been off before the next day
    dealsOffFrom: String, // Nearby Deals was switched off for this shop (limit 0) from this day
    // The owner's answer to the "delete feedback older than 2 months?" pop-up:
    // asked again 2 months after answering; "later" snoozes it for a week.
    feedbackReminder: { answeredAt: Date, snoozeUntil: Date },
  },
  { timestamps: true }
);

// A wallet can discount only one shop; shops without a wallet are not indexed.
// The customer app asks for the shops inside a box around a position: these let the database find them without reading every shop.
ShopSchema.index({ "dealsLocation.lat": 1, "dealsLocation.lng": 1 }, { partialFilterExpression: { dealsLimit: { $gt: 0 } } });
ShopSchema.index({ tokenWallet: 1 }, { unique: true, partialFilterExpression: { tokenWallet: { $type: "string" } } });

ShopSchema.pre("save", function () {
  if (this.isModified("status")) this.pausedAt = this.status === "paused" ? new Date() : undefined;
});

export default mongoose.models.Shop || mongoose.model("Shop", ShopSchema);
