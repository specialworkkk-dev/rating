import mongoose from "mongoose";

// One document per Indian calendar day: how many real ratings that day had,
// how many RBT were burned for them, and the blockchain transaction.
const TokenBurnSchema = new mongoose.Schema(
  {
    _id: String, // "YYYY-MM-DD"
    network: String,
    ratings: Number,
    tokens: Number, // whole tokens burned
    status: { type: String, enum: ["pending", "sent", "confirmed", "failed", "skipped"], default: "pending" },
    nonce: Number, // the burn wallet's transaction number reserved for this day
    txHash: String,
    prevTxHashes: [String], // earlier hashes of this day (replaced by a re-send); one of them may still be mined
    sentAt: Date, // when txHash was sent (a transaction nobody has seen for 30 min is sent again, same number)
    blockNumber: Number,
    note: String,
    error: String,
    lockUntil: Date,
  },
  { versionKey: false, timestamps: true }
);

export default mongoose.models.TokenBurn || mongoose.model("TokenBurn", TokenBurnSchema);
