import mongoose from "mongoose";

// A scan ticket that has been used for a rating. Kept only as long as the ticket could still be valid,
// so a ticket can't be used twice. The unique _id makes "use it" one atomic insert.
const TicketUseSchema = new mongoose.Schema(
  {
    _id: String, // `${issued}.${nonce}` of the ticket
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false }
);
TicketUseSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.TicketUse || mongoose.model("TicketUse", TicketUseSchema);
