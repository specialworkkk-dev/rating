// Makes sure every model's database indexes exist.
//
// Mongoose can do this by itself every time a server instance starts ("autoIndex"), but on Vercel instances start and stop
// all the time, and each start would send a "make sure this index exists" command for every model it touches, forever.
// So in production that is switched off (lib/db.js) and this runs once a night from the cron instead. A new index added to a
// model in a release is therefore built by the next night's run (or at once with `npm run migrate`).
import AdCampaign from "@/models/AdCampaign";
import AdStat from "@/models/AdStat";
import AppSetting from "@/models/AppSetting";
import Boost from "@/models/Boost";
import CoinInterest from "@/models/CoinInterest";
import CoinPost from "@/models/CoinPost";
import CustomerReport from "@/models/CustomerReport";
import Deal from "@/models/Deal";
import DealListing from "@/models/DealListing";
import DealsAccess from "@/models/DealsAccess";
import DealStat from "@/models/DealStat";
import DealVisit from "@/models/DealVisit";
import DealVisitDay from "@/models/DealVisitDay";
import NearbyDay from "@/models/NearbyDay";
import DealReaction from "@/models/DealReaction";
import DealTap from "@/models/DealTap";
import DirectTap from "@/models/DirectTap";
import ErrorLog from "@/models/ErrorLog";
import Feedback from "@/models/Feedback";
import Follower from "@/models/Follower";
import LinkStat from "@/models/LinkStat";
import NearbyPush from "@/models/NearbyPush";
import NearbyRemind from "@/models/NearbyRemind";
import PushGroup from "@/models/PushGroup";
import Offer from "@/models/Offer";
import OfferUsage from "@/models/OfferUsage";
import RateLimit from "@/models/RateLimit";
import Rating from "@/models/Rating";
import Scan from "@/models/Scan";
import ServiceSetting from "@/models/ServiceSetting";
import Shop from "@/models/Shop";
import ShopDay from "@/models/ShopDay";
import ShopMonth from "@/models/ShopMonth";
import ShopPage from "@/models/ShopPage";
import ShopPayment from "@/models/ShopPayment";
import ShopTotals from "@/models/ShopTotals";
import TicketUse from "@/models/TicketUse";
import TokenBurn from "@/models/TokenBurn";
import User from "@/models/User";
import WhatsAppOptIn from "@/models/WhatsAppOptIn";
import WheelSpin from "@/models/WheelSpin";

const MODELS = [AdCampaign, AdStat, AppSetting, Boost, CoinInterest, CoinPost, CustomerReport, Deal, DealListing, DealReaction, DealsAccess, DealStat, DealTap, DealVisit, DealVisitDay, DirectTap, ErrorLog, Feedback, Follower, LinkStat, NearbyDay, NearbyPush, NearbyRemind, Offer, OfferUsage, PushGroup, RateLimit, Rating, Scan, ServiceSetting, Shop, ShopDay, ShopMonth, ShopPage, ShopPayment, ShopTotals, TicketUse, TokenBurn, User, WhatsAppOptIn, WheelSpin];

/** Creates any missing index (existing ones are left alone). Returns { models, failed: { model: message } }. */
export async function ensureIndexes() {
  const failed = {};
  for (const M of MODELS) {
    try {
      await M.createIndexes();
    } catch (err) {
      failed[M.modelName] = String(err?.message || err).slice(0, 200); // e.g. an index that exists with other options: the admin decides, nothing is dropped here
    }
  }
  return { models: MODELS.length, failed };
}
