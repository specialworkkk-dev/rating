import { connectDB } from "@/lib/db";
import { getSupportPhone } from "@/lib/supportPhone";
import { afterFail, helpWanted, KEEP_MINUTES, secondsLeft } from "@/lib/dealsLockoutCore";
import { getClientIp, hashIp, ipGroup } from "@/lib/rateLimit";
import DealsAccess from "@/models/DealsAccess";
import RateLimit from "@/models/RateLimit";

/** The counter's name: this network + this shop (so one person's wrong tries never lock the same shop for someone on another network). */
export const failKey = (headersLike, slug) => {
  const get = (n) => (typeof headersLike.get === "function" ? headersLike.get(n) : headersLike[n]);
  const fwd = get("x-forwarded-for");
  const ip = fwd ? fwd.split(",")[0].trim() : get("x-real-ip") || "unknown";
  return `dlfail:${hashIp(ipGroup(ip))}:${slug}`;
};
export const failKeyFromRequest = (req, slug) => `dlfail:${hashIp(ipGroup(getClientIp(req)))}:${slug}`;

/** { fails, wait } now: wait = seconds the box is still locked. A counter older than 15 minutes counts as zero. */
export async function readFails(key) {
  await connectDB();
  const doc = await RateLimit.findById(key).select("count until expiresAt").lean();
  if (!doc || !(doc.expiresAt > new Date())) return { fails: 0, wait: 0 };
  return { fails: doc.count || 0, wait: secondsLeft(doc.until) };
}

/** One more wrong password. Returns { fails, wait }. */
export async function recordFail(key) {
  await connectDB();
  const cur = await readFails(key);
  if (cur.fails === 0) await RateLimit.deleteOne({ _id: key, expiresAt: { $lte: new Date() } }); // an old counter that the database hasn't cleaned yet
  const expiresAt = new Date(Date.now() + KEEP_MINUTES * 60_000);
  let doc;
  try {
    doc = await RateLimit.findOneAndUpdate({ _id: key }, { $inc: { count: 1 }, $set: { expiresAt } }, { upsert: true, returnDocument: "after", lean: true });
  } catch (err) {
    if (err?.code !== 11000) throw err;
    doc = await RateLimit.findOneAndUpdate({ _id: key }, { $inc: { count: 1 }, $set: { expiresAt } }, { returnDocument: "after", lean: true });
  }
  const next = afterFail(doc.count - 1);
  if (next.until && doc.count >= 1) {
    await RateLimit.updateOne({ _id: key }, { $set: { until: new Date(next.until) } });
    return { fails: doc.count, wait: secondsLeft(next.until) };
  }
  return { fails: doc.count, wait: secondsLeft(doc.until) };
}

/** The password was right: forget the wrong tries (and so hide the help number again). */
export async function clearFails(key) {
  await connectDB();
  await RateLimit.deleteOne({ _id: key });
}

/** The help phone number for a shop: its own (the admin typed it for this shop), else the admin's support number, else "". */
export async function helpPhoneOf(shopId) {
  await connectDB();
  const a = await DealsAccess.findById(shopId).select("helpPhone").lean();
  if (a?.helpPhone) return a.helpPhone;
  try {
    return (await getSupportPhone()) || ""; // so a vendor who forgot the password is never left with no number to call
  } catch {
    return "";
  }
}

/** What the sign-in box should show right now for this visitor: { wait, showHelp, help }. The number is only handed out once 5 wrong tries were made. */
export async function loginHelpState(key, shopId) {
  const { fails, wait } = await readFails(key);
  const showHelp = helpWanted(fails);
  return { wait, showHelp, help: showHelp ? await helpPhoneOf(shopId) : "" };
}
