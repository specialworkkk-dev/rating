import mongoose from "mongoose";
import { refreshPosts } from "@/lib/coinPosts";
import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { requireApiPerm } from "@/lib/session";
import CoinPost from "@/models/CoinPost";

/** Admin: hide / show or pin / unpin a post. Body: { hidden?, pinned? }. */
export async function PATCH(req, { params }) {
  const { error } = await requireApiPerm("coin");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid id");
  const body = await readJson(req);
  const set = {};
  if (typeof body.hidden === "boolean") set.hidden = body.hidden;
  if (typeof body.pinned === "boolean") set.pinned = body.pinned;
  if (!Object.keys(set).length) return bad("Nothing to change");
  await connectDB();
  const post = await CoinPost.findOneAndUpdate({ _id: id }, { $set: set }, { returnDocument: "after" }).lean();
  if (!post) return bad("Post not found", 404);
  // One banner at a time: the one shown again takes the place of the one that is up (one planned for later stays planned).
  const now = new Date();
  if (set.hidden === false && post.kind === "banner" && post.publishAt <= now) await CoinPost.updateMany({ _id: { $ne: post._id }, kind: "banner", hidden: { $ne: true }, publishAt: { $lte: now } }, { $set: { hidden: true } });
  refreshPosts();
  return Response.json({ ok: true });
}

/** Admin: delete a post for good. */
export async function DELETE(_req, { params }) {
  const { error } = await requireApiPerm("coin");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid id");
  await connectDB();
  await CoinPost.deleteOne({ _id: id });
  refreshPosts();
  return Response.json({ ok: true });
}
