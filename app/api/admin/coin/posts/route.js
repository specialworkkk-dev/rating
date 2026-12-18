import { cleanPost, refreshPosts } from "@/lib/coinPosts";
import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { requireApiRole } from "@/lib/session";
import CoinPost from "@/models/CoinPost";

/** Admin: add an update to the coin page. */
export async function POST(req) {
  const { user, error } = await requireApiRole("admin");
  if (error) return error;
  const { value, error: problem } = cleanPost(await readJson(req));
  if (problem) return bad(problem);
  await connectDB();
  // A page has one banner at a time: a new banner hides the older ones.
  // (A banner scheduled for later leaves the current one up until its time comes.)
  if (value.kind === "banner" && (!value.publishAt || value.publishAt <= new Date())) await CoinPost.updateMany({ kind: "banner", hidden: { $ne: true } }, { $set: { hidden: true } });
  const post = await CoinPost.create({ ...value, by: user.email });
  refreshPosts();
  return Response.json({ ok: true, id: String(post._id) });
}
