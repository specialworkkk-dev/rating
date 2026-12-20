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
    // _id "burnlock": only one burn at a time (a short lease, so a crashed run can't block burning for long).
    leaseUntil: Date,
    leaseId: String,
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
    // Whole-app milestones (all shops' scans together): celebrate and announce a fixed bonus burn. Off by default.
    milestonesOn: Boolean,
    milestones: [
      {
        _id: String,
        scans: Number,
        title: String,
        message: String,
        kind: String,
        bonusRbt: Number,
        txUrl: String,
        reachedAt: Date,
        reachedScans: Number,
      },
    ],
    // Where the admin posts cards: "@channelname" or a numeric id (public, not a secret). The bot token is only in Vercel.
    tgChat: String,
    cardLog: [{ _id: false, at: Date, by: String, chat: String, messageId: Number, kind: String, title: String }],
    // The last celebration the admin played on the coin page. `seq` goes up by one each time.
    celebration: { seq: Number, kind: String, title: String, message: String, at: Date },
    // _id "token": public token settings typed in Admin → Token. A value set here wins over the
    // Vercel setting of the same name. Never a private key.
    cfg: {
      network: String,
      rpc: String,
      token: String,
      vesting: String,
      liquidity: String,
      pair: String,
      reserve: String,
      startDay: String,
      perRating: Number,
      maxPerDay: Number,
      tiers: [{ _id: false, min: Number, pct: Number }],
      at: Date,
      by: String,
    },
    cfgHistory: [{ _id: false, at: Date, by: String, changes: [String] }],
    history: [{ _id: false, key: String, on: Boolean, at: Date, by: String }],
  },
  { versionKey: false }
);

export default mongoose.models.AppSetting || mongoose.model("AppSetting", AppSettingSchema);
