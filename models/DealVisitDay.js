import mongoose from "mongoose";

// How many customer phones opened the Nearby Deals app on one day, once that day is over: the total that stays when the one-per-phone
// records (models/DealVisit.js) are deleted. `_id` is the India day "YYYY-MM-DD". Written by lib/visits.js.
const DealVisitDaySchema = new mongoose.Schema({ _id: String, n: { type: Number, required: true } }, { versionKey: false });

export default mongoose.models.DealVisitDay || mongoose.model("DealVisitDay", DealVisitDaySchema);
