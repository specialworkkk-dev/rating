import mongoose from "mongoose";

// One kind of error (not one record per time it happened): Admin → Services → Errors. `_id` is a hash of what makes it the same error.
// It never holds who it happened to: phone numbers, e-mail, ids and typed text are taken out before it is saved (lib/errorLogCore.js).
const ErrorLogSchema = new mongoose.Schema(
  {
    _id: String,
    kind: String, // server | phone | job
    app: String, // ERROR_APPS
    where: String, // the page or route, without shop names
    message: String,
    stack: String,
    count: { type: Number, default: 0 },
    firstAt: Date,
    lastAt: Date,
    version: String, // the app version it was last seen in
    solvedAt: Date,
    solvedBy: String,
    cameBack: Boolean, // seen again after it was marked as solved
    purgeAt: Date, // 30 days after it was last seen
  },
  { versionKey: false }
);

ErrorLogSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.ErrorLog || mongoose.model("ErrorLog", ErrorLogSchema);
