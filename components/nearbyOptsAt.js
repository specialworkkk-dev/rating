// When the admin last changed a switch, as far as this open app has heard (from its page or any answer). Asked with every list, so the
// network can't answer with the switches from before (lib/nearbyOptsCore.js, optsParam).
let known = 0;
export const optsAt = () => known;
export const noteOpts = (at) => {
  if (Number.isFinite(at) && at > known) known = at;
};
