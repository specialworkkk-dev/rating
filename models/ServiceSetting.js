import mongoose from "mongoose";

// The admin's choices for each outside service (plan, monthly cost, limit),
// plus the last run of the daily cleanup. _id = "vercel" | "mongodb".
const ServiceSettingSchema = new mongoose.Schema(
  {
    _id: String,
    plan: String, // a plan id from lib/servicePlans.js
    cost: Number, // ₹ per month, as the admin entered it
    limit: Number, // function calls / month (Vercel) or MB (MongoDB)
    lastCleanup: {
      at: Date,
      deletedBefore: String,
      keepMonths: Number,
      shops: Number,
      shopsDone: Number,
      deleted: { ratings: Number, scans: Number, direct: Number },
    },
    // Last downloaded backup (admin Services page).
    // ("type" must be wrapped: a bare `type:` key would set the field's own type.)
    lastBackup: { at: Date, type: { type: String }, counts: mongoose.Schema.Types.Mixed, auto: Boolean },
    // The automatic backup (lib/backupStore.js): the last one that worked, and what went wrong since (none: nothing).
    lastAuto: { at: Date, type: { type: String }, size: Number, shops: Number, key: String },
    autoError: { at: Date, text: String, emptied: Boolean }, // emptied: most shops were gone, so nothing old is deleted until the admin presses "Back up now"
  },
  { versionKey: false, timestamps: { createdAt: false, updatedAt: true } }
);

export default mongoose.models.ServiceSetting || mongoose.model("ServiceSetting", ServiceSettingSchema);
