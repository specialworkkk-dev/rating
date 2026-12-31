import mongoose from "mongoose";

// "Remind me" on one product: one notification shortly before it ends. `_id` is "<phone id>:<product id>".
const NearbyRemindSchema = new mongoose.Schema(
  {
    _id: String,
    pushId: { type: String, required: true },
    dealId: { type: mongoose.Schema.Types.ObjectId, required: true },
    notifyAt: { type: Date, required: true },
    sentAt: Date,
    purgeAt: Date,
  },
  { versionKey: false }
);

NearbyRemindSchema.index({ sentAt: 1, notifyAt: 1 });
NearbyRemindSchema.index({ pushId: 1 });
NearbyRemindSchema.index({ dealId: 1 }); // a product's last day moved, or its shop was deleted
NearbyRemindSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.NearbyRemind || mongoose.model("NearbyRemind", NearbyRemindSchema);
