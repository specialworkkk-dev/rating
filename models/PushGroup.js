import mongoose from "mongoose";

// The notification queue (lib/pushGroups.js). One time of day is cut into groups of about 2,000 phones that several workers send at the same time.
// `_id` "<day>:<slot>" is the plan itself (written last: without it the groups don't count), "<day>:<slot>:<number>" one group of it.
// A group is a stretch of phone ids, never a list of phones.
const PushGroupSchema = new mongoose.Schema(
  {
    _id: String,
    state: String, // plan | waiting | working | done | failed | dropped (the queue was switched off)
    from: String, // the first ids of the group: from <= id < to ("" = no end)
    to: String,
    until: Date, // working: whose worker says nothing by then has stopped, and another takes the group
    lock: String,
    notBefore: Date, // waiting: try again from then on
    tries: Number,
    totals: { type: mongoose.Schema.Types.Mixed, default: undefined },
    groups: Number, // plan: how many
    phones: Number, // plan: about how many phones
    startedAt: Date, // plan
    purgeAt: Date,
  },
  { versionKey: false }
);

PushGroupSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.PushGroup || mongoose.model("PushGroup", PushGroupSchema);
