import mongoose from "mongoose";
import { refreshPosts } from "@/lib/coinPosts";
import { connectDB } from "@/lib/db";
import { bad, readJson } from "@/lib/http";
import { requireApiRole } from "@/lib/session";
import CoinPost from "@/models/CoinPost";

/** Admin: hide / show or pin / unpin a post. Body: { hidden?, pinned? }. */
export async function PATCH(req, { params }) {
  const { error } = await requireApiRole("admin");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid id");
  const body = await readJson(req);
  const set = {};
  if (typeof body.hidden === "boolean") set.hidden = body.hidden;
  if (typeof body.pinned === "boolean") set.pinned = body.pinned;
  if (!Object.keys(set).length) return bad("Nothing to change");
  await connectDB();
  const res = await CoinPost.updateOne({ _id: id }, { $set: set });
  if (!res.matchedCount) return bad("Post not found", 404);
  refreshPosts();
  return Response.json({ ok: true });
}

/** Admin: delete a post for good. */
export async function DELETE(_req, { params }) {
  const { error } = await requireApiRole("admin");
  if (error) return error;
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) return bad("Invalid id");
  await connectDB();
  await CoinPost.deleteOne({ _id: id });
  refreshPosts();
  return Response.json({ ok: true });
}
