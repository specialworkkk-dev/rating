// The days a paid boost was not shown: its shop was off (paused, plan over), or its banner was paused, or all banners were switched off.
// The money-back calculator gives those days back.
import { offsOf } from "@/lib/dealsBilling";
import { switchTimes } from "@/lib/offDaysCore";
import AdCampaign from "@/models/AdCampaign";
import AppSetting from "@/models/AppSetting";

/** The times these paid bookings were not shown to customers: Map(booking id -> [{ from, to }]). */
export async function unseenTimes(boosts) {
  if (!boosts.length) return new Map();
  const banners = boosts.filter((b) => b.type === "banner");
  const [offs, campaigns, ads] = await Promise.all([
    offsOf({ _id: { $in: [...new Set(boosts.map((b) => String(b.shopId)))] } }),
    banners.length ? AdCampaign.find({ _id: { $in: banners.map((b) => b.campaignId).filter(Boolean) } }).select("paused pauses updatedAt").lean() : [],
    banners.length ? AppSetting.findById("ads").select("adsOff adsOffs adsChangedAt").lean() : null,
  ]);
  const byId = new Map(campaigns.map((c) => [String(c._id), c]));
  const all = switchTimes(ads?.adsOffs, ads?.adsOff, ads?.adsChangedAt);
  return new Map(
    boosts.map((b) => {
      const c = b.type === "banner" ? byId.get(String(b.campaignId)) : null;
      return [String(b._id), [...(offs.get(String(b.shopId)) || []), ...(b.type === "banner" ? all : []), ...(c ? switchTimes(c.pauses, c.paused, c.updatedAt) : [])]];
    })
  );
}
