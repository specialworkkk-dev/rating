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
    ticketsRequired: Switch, // only ratings with a scan ticket count toward the burn (from the day after it is switched on)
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
    // _id "nearbyopts": the optional new parts of the lari wala screen and the customer app (all off until the admin switches them on).
    optNewLook: Boolean, // the first version: one switch for both looks (only read, until each has been set on its own)
    optLookCustomer: Boolean,
    optLookLari: Boolean,
    optLookAt: Date, // when the customer app's look was last changed: an app that is open compares it with its own
    optLariFirst: Boolean,
    optLariKeepAll: Boolean,
    optLariCat: Boolean,
    optLariLoc: Boolean,
    optLariHere: Boolean,
    optSoldOut: Boolean,
    optLariVoice: Boolean,
    optNewChips: Boolean,
    optLightPage: Boolean,
    optFeed: Boolean,
    optVoice: Boolean,
    optSuggest: Boolean, // customer app: searching by voice
    optOpenNow: Boolean,
    optReport: Boolean,
    optChangedAt: Date,
    optChangedBy: String,
    // _id "support": the phone shops call or WhatsApp to renew (Admin → Shops). Shown in the "plan ends soon" pop-up.
    supportPhone: String,
    supportChangedAt: Date,
    supportChangedBy: String,
    // _id "deals": Nearby Deals rules shared by all shops (a shop can have its own).
    dealsMaxDays: Number,
    dealsPrice: Number,
    dealsSlotsOn: Boolean, // product-photo slots: off until the admin switches them on
    dealsSlots: Number, // the shared number of slots (blank = 50)
    dealsChangedAt: Date,
    dealsChangedBy: String,
    // _id "economy": Nearby Deals "economy mode" (both switches off until the admin turns them on; the percent is written by the hourly usage check).
    ecoAuto: Boolean,
    ecoManual: Boolean,
    ecoPercent: Number,
    ecoAt: Date,
    ecoChangedAt: Date,
    ecoChangedBy: String,
    // _id "queues": the three waiting lines (lib/queues.js), all off until the admin switches them on.
    qPush: Boolean, // notifications in groups, several workers at once
    qTaps: Boolean, // taps, likes and banner counts wait in Redis
    qVisits: Boolean, // the customers of a day are counted in Redis
    qChangedAt: Date,
    qChangedBy: String,
    qTick: Date, // when the every-minute job last came by
    qSave: { at: Date, saved: Number, ms: Number }, // the last time waiting counts were saved
    // _id "ads": the master switch of the paid banners in the Nearby Deals app (missing = on; with no campaigns nothing shows anyway).
    adsOff: Boolean,
    adsOffs: { type: [{ _id: false, from: String, to: { type: String, default: null } }], default: undefined }, // the days all banners were off (to: null = still): paid shop banners lost them
    adsChangedAt: Date,
    adsChangedBy: String,
    // _id "posterbrand": the "Nearby Deals" badge (logo + line) printed above the QR on posters of shops the admin switched it on for.
    pbText: { en: String, hi: String, gu: String }, // blank = the built-in line
    pbLogo: String, // a small PNG as a data address; missing = the Nearby Deals icon that ships with the app
    pbChangedAt: Date,
    pbChangedBy: String,
    // _id "boost": Boost settings the admin typed (price table, areas, lengths, caps, payment words). The whole thing is checked by cleanBoostConfig.
    boostCfg: mongoose.Schema.Types.Mixed,
    boostPaused: Boolean, // true = no new requests (bookings already paid keep running)
    boostChangedAt: Date,
    boostChangedBy: String,
    // _id "nearbyguide": admin switch for the walk preview in the Nearby Deals app (missing = off).
    guideWalkOn: Boolean,
    guideChangedAt: Date,
    guideChangedBy: String,
    // _id "usagealert": what the hosting-usage alert last told the admin (so it only speaks when something changes).
    alertSignature: String,
    alertAt: Date,
    alertCount: Number,
    // _id "nearbypush": when each Nearby Deals notification job last ran { morning: { at, sent, candidates }, ..., remind: {...} }, so the admin can see the scheduler is connected.
    pushRuns: mongoose.Schema.Types.Mixed,
    // The same document: how far each of those jobs is (lib/pushRuns.js) { morning: { lock, until, day, startedAt, state, ... } }, so one with very many phones is carried on by the next call.
    pushWork: mongoose.Schema.Types.Mixed,
    // _id "adminshops": goes up by one each time the admin changes a shop, so the admin home list is rebuilt at once.
    shopsVer: Number,
    // Whole-app milestones (all shops' scans together): celebrate and announce a fixed bonus burn. Off by default.
    milestonesOn: Boolean,
    // false/missing = a reached milestone waits for the admin's approval before it is announced (the safe default).
    milestonesAutoPublish: Boolean,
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
        pendingAt: Date, // the scan total passed this goal and it is waiting for the admin to approve the announcement
        pendingScans: Number,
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
      perShopDaily: Number,
      holdMin: Number,
      holdRatio: Number,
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
