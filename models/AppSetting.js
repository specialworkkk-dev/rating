import mongoose from "mongoose";

// Admin switches that change behaviour without a redeploy. _id = "token".
// Every change is kept in `history` (who and when), as a record.
const Switch = { on: { type: Boolean, default: false }, at: Date, by: String };

const AppSettingSchema = new mongoose.Schema(
  {
    _id: String,
    ownersTold: Switch, // token section in the Terms; owners agree again
    legalOk: Switch, // lawyer and CA approved: real network allowed
    burnsPaused: Switch, // stop the daily burn
    holdDiscount: Switch, // owners who hold RBT get a discount on the base plan
    // _id "data": how many months of raw records (each rating, scan, Google tap) to keep.
    rawKeepMonths: Number,
    rawKeepChangedAt: Date,
    rawKeepChangedBy: String,
    // _id "coin": the public RBT coin page (off by default).
    enabled: Boolean,
    telegramUrl: String,
    origin: String,
    coinChangedAt: Date,
    coinChangedBy: String,
    // The last celebration the admin played on the coin page. `seq` goes up by one each time.
    celebration: { seq: Number, kind: String, title: String, message: String, at: Date },
    history: [{ _id: false, key: String, on: Boolean, at: Date, by: String }],
  },
  { versionKey: false }
);

export default mongoose.models.AppSetting || mongoose.model("AppSetting", AppSettingSchema);
