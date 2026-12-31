import mongoose from "mongoose";

// How many customer phones opened the Nearby Deals app on one day, once that day is over: the total that stays when the one-per-phone
// records (models/DealVisit.js) are deleted. `_id` is the India day "YYYY-MM-DD". Written by lib/visits.js.
const DealVisitDaySchema = new mongoose.Schema({
    _id: String,
    n: Number, // the day's total, once the day is over (missing while it is still running)
    live: Number, // the phones counted in Redis that day (Admin → Services → Queues); the others have a record in DealVisit
  }, { versionKey: false });

export default mongoose.models.DealVisitDay || mongoose.model("DealVisitDay", DealVisitDaySchema);
