import { createHash } from "node:crypto";

// CLOUDINARY_API_BASE exists only so tests can point at a fake server.
const apiBase = () => (process.env.CLOUDINARY_API_BASE || "https://api.cloudinary.com").replace(/\/+$/, "");

export function cloudinaryConfigured() {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

/** Signed upload via Cloudinary's REST API (no SDK needed). Returns the https URL. */
export async function uploadImage(file, { folder = "review-booster/logos" } = {}) {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } =
    process.env;

  const timestamp = Math.floor(Date.now() / 1000);
  // Params must be sorted alphabetically before signing.
  const toSign = `folder=${folder}&timestamp=${timestamp}`;
  const signature = createHash("sha1").update(toSign + secret).digest("hex");

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", key);
  form.append("timestamp", String(timestamp));
  form.append("folder", folder);
  form.append("signature", signature);

  const res = await fetch(`${apiBase()}/v1_1/${cloud}/image/upload`, {
    method: "POST",
    body: form,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message || `Cloudinary upload failed (${res.status})`);
  return json.secure_url;
}

const sign = (params, secret) =>
  createHash("sha1")
    .update(
      Object.keys(params)
        .sort()
        .map((k) => `${k}=${params[k]}`)
        .join("&") + secret
    )
    .digest("hex");

/**
 * The Cloudinary "public id" of a photo WE uploaded (offers, products or a shop front), from its URL; else null.
 * Only our own cloud and only these folders, so nothing else (logos, other people's images) can ever be deleted.
 */
export function publicIdFromUrl(url, cloud = process.env.CLOUDINARY_CLOUD_NAME) {
  if (typeof url !== "string" || !cloud) return null;
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.hostname !== "res.cloudinary.com" || u.search || u.hash) return null;
  const m = u.pathname.match(/^\/([^/]+)\/image\/upload\/(?:[^/]+\/)*?(?:v\d+\/)?(review-booster\/(?:offers|deals|shopfront)\/[a-f0-9]{24}\/[A-Za-z0-9_-]+)(?:\.[A-Za-z0-9]+)?$/);
  return m && m[1] === cloud ? m[2] : null;
}

/** The same for a shop logo the admin uploaded. Kept apart, so only the code that means to delete a logo can. */
export function logoIdFromUrl(url, cloud = process.env.CLOUDINARY_CLOUD_NAME) {
  if (typeof url !== "string" || !cloud) return null;
  const m = url.match(/^https:\/\/res\.cloudinary\.com\/([^/]+)\/image\/upload\/(?:v\d+\/)?(review-booster\/logos\/[A-Za-z0-9_-]+)(?:\.[A-Za-z0-9]+)?$/);
  return m && m[1] === cloud ? m[2] : null;
}

/** Delete one photo of ours from Cloudinary (best effort: the caller decides what a failure means). */
export async function destroyImage(url, idOf = publicIdFromUrl) {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  const publicId = idOf(url);
  if (!publicId || !key || !secret) return false;
  const timestamp = Math.floor(Date.now() / 1000);
  const form = new FormData();
  form.append("public_id", publicId);
  form.append("timestamp", String(timestamp));
  form.append("api_key", key);
  form.append("signature", sign({ public_id: publicId, timestamp }, secret));
  const res = await fetch(`${apiBase()}/v1_1/${cloud}/image/destroy`, { method: "POST", body: form });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message || `Cloudinary delete failed (${res.status})`);
  return json.result === "ok";
}

/** Every photo of ours under a folder prefix like "review-booster/deals/": [{ publicId, createdAt }]. */
export async function listPublicIds(prefix) {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  const out = [];
  let cursor = null;
  do {
    const q = new URLSearchParams({ prefix, max_results: "500", ...(cursor ? { next_cursor: cursor } : {}) });
    const res = await fetch(`${apiBase()}/v1_1/${cloud}/resources/image/upload?${q}`, { headers: { authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}` } });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json?.error?.message || `Cloudinary list failed (${res.status})`);
    for (const r of json.resources || []) out.push({ publicId: r.public_id, createdAt: new Date(r.created_at) });
    cursor = json.next_cursor || null;
  } while (cursor);
  return out;
}
