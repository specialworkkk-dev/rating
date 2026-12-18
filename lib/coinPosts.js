// Updates on the public coin page: the rules for a post, and the cached list the public API shows.
import { revalidateTag, unstable_cache } from "next/cache";
import { connectDB } from "@/lib/db";
import { plainText } from "@/lib/coinCelebrations";
import { withHttps } from "@/lib/urlInput";
import CoinPost from "@/models/CoinPost";

export const COIN_POSTS_TAG = "coin-posts";
export const POST_KINDS = ["news", "event", "banner"];
const EVENT_LIVE_MS = 3 * 60 * 60 * 1000; // an event stays up for 3 hours after it starts

export function cleanHttps(v, max) {
  if (typeof v !== "string") return null;
  const s = withHttps(v);
  if (!s || s.length > max) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
}

const toDate = (v) => {
  if (typeof v !== "string" || !v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Check what the admin typed. Returns { value } or { error }. */
export function cleanPost(body) {
  if (!body || typeof body !== "object") return { error: "Bad request" };
  const kind = body.kind;
  if (!POST_KINDS.includes(kind)) return { error: "Choose News, Event or Banner" };
  const title = plainText(body.title, kind === "banner" ? 100 : 80);
  if (!title) return { error: kind === "banner" ? "Write the banner line" : "Write a title" };
  const value = { kind, title, pinned: Boolean(body.pinned) };

  if (kind !== "banner") {
    const text = plainText(body.text, 300);
    if (text) value.text = text;
    if (body.imageUrl) {
      const img = cleanHttps(body.imageUrl, 300);
      if (!img) return { error: "That picture address doesn’t look right" };
      value.imageUrl = img;
    }
  }
  if (body.link) {
    const link = cleanHttps(body.link, 200);
    if (!link) return { error: "That link doesn’t look right" };
    value.link = link;
  }
  if (kind === "event") {
    const startsAt = toDate(body.startsAt);
    if (!startsAt) return { error: "Choose the date and time of the event" };
    if (startsAt.getTime() < Date.now() - 60 * 60 * 1000) return { error: "That time has already passed" };
    value.startsAt = startsAt;
  }
  if (body.publishAt) {
    const publishAt = toDate(body.publishAt);
    if (!publishAt) return { error: "Bad publish time" };
    value.publishAt = publishAt;
  }
  return { value };
}

export const refreshPosts = () => revalidateTag(COIN_POSTS_TAG, { expire: 0 });

const iso = (d) => (d ? new Date(d).toISOString() : null);

/** What visitors see: one banner and up to 5 posts. Cached for 60 s and cleared when the admin changes anything. */
export const getPublicPosts = unstable_cache(
  async () => {
    await connectDB();
    const now = new Date();
    const live = { hidden: { $ne: true }, publishAt: { $lte: now } };
    const bannerRow = await CoinPost.findOne({ ...live, kind: "banner" }).sort({ publishAt: -1 }).lean();
    const rows = await CoinPost.find({
      ...live,
      kind: { $ne: "banner" },
      $or: [{ kind: { $ne: "event" } }, { startsAt: { $gte: new Date(now.getTime() - EVENT_LIVE_MS) } }],
    })
      .sort({ pinned: -1, publishAt: -1 })
      .limit(30)
      .lean();
    const shape = (r) => ({
      id: String(r._id),
      kind: r.kind,
      title: r.title,
      text: r.text || "",
      link: r.link || null,
      imageUrl: r.imageUrl || null,
      startsAt: iso(r.startsAt),
      publishAt: iso(r.publishAt),
      pinned: Boolean(r.pinned),
    });
    return { banner: bannerRow ? shape(bannerRow) : null, posts: rows.slice(0, 5).map(shape) };
  },
  ["coin-public-posts-v1"],
  { tags: [COIN_POSTS_TAG], revalidate: 60 }
);
