// Offer photos. Stored on Cloudflare R2 (S3-compatible, generous free tier,
// served from Cloudflare's network) when its keys are set; otherwise on
// Cloudinary if that is set up; otherwise uploads are refused with a clear
// message. No SDK: R2 uploads are signed here with AWS Signature V4.
//
// R2 settings (Vercel → Environment Variables):
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY (Secret),
//   R2_BUCKET, R2_PUBLIC_URL (e.g. https://pub-xxxx.r2.dev, no trailing slash)
//   R2_ENDPOINT (optional, only for other S3-compatible storage or tests)
import { createHash, createHmac } from "node:crypto";
import { bucketKey, LOGO_KEY, PHOTO_KEY } from "@/lib/photoKey";
import { isThumbKey, thumbKey } from "@/lib/thumbCore";
import Shop from "@/models/Shop";
import { cloudinaryConfigured, destroyImage as cloudinaryDestroy, listPublicIds, logoIdFromUrl, publicIdFromUrl, uploadImage as cloudinaryUpload } from "@/lib/cloudinary";

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const hmac = (key, data) => createHmac("sha256", key).update(data).digest();
const encodePath = (p) => p.split("/").map((s) => encodeURIComponent(s)).join("/");

/**
 * AWS Signature V4 headers for one request (exported for the test against
 * AWS's published example). `headers` must include host; names lowercase.
 */
export function signV4({ method, host, path, query = "", headers, payloadHash, accessKeyId, secretAccessKey, region, service = "s3", amzDate }) {
  const all = { ...headers, host, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate };
  const names = Object.keys(all).map((n) => n.toLowerCase()).sort();
  const canonicalHeaders = names.map((n) => `${n}:${String(all[n]).trim()}\n`).join("");
  const signedHeaders = names.join(";");
  const canonicalRequest = [method, path, query, canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonicalRequest)].join("\n");
  const kSigning = hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, dateStamp), region), service), "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");
  return {
    ...all,
    authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

const r2 = () => {
  const e = process.env;
  const ok = e.R2_ACCOUNT_ID && e.R2_ACCESS_KEY_ID && e.R2_SECRET_ACCESS_KEY && e.R2_BUCKET && e.R2_PUBLIC_URL;
  // R2_ENDPOINT (optional): another S3-compatible address, also used for tests.
  const endpoint = (e.R2_ENDPOINT || `https://${(e.R2_ACCOUNT_ID || "").trim()}.r2.cloudflarestorage.com`).replace(/\/+$/, "");
  return ok
    ? {
        endpoint,
        host: new URL(endpoint).host,
        bucket: e.R2_BUCKET.trim(),
        accessKeyId: e.R2_ACCESS_KEY_ID.trim(),
        secretAccessKey: e.R2_SECRET_ACCESS_KEY.trim(),
        publicUrl: e.R2_PUBLIC_URL.trim().replace(/\/+$/, ""),
      }
    : null;
};

/** Which store is in use: "r2", "cloudinary" or null (uploads off). */
export const imageStore = () => (r2() ? "r2" : cloudinaryConfigured() ? "cloudinary" : null);

// S3 query strings are signed in sorted, strictly encoded form.
const encodeQ = (v) => encodeURIComponent(v).replace(/[!'()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);

/** One signed request. `c`: which bucket (the photos' unless another is given: lib/backupStore.js). */
export async function r2Request(method, key, body, contentType, query = null, cacheControl = null, c = r2()) {
  const path = key == null ? `/${c.bucket}` : `/${c.bucket}/${encodePath(key)}`;
  const qs = query
    ? Object.keys(query)
        .sort()
        .map((k) => `${encodeQ(k)}=${encodeQ(query[k])}`)
        .join("&")
    : "";
  const amzDate = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const payloadHash = sha256(body || "");
  const headers = signV4({
    method,
    host: c.host,
    path,
    query: qs,
    headers: { ...(contentType ? { "content-type": contentType } : {}), ...(cacheControl ? { "cache-control": cacheControl } : {}) },
    payloadHash,
    accessKeyId: c.accessKeyId,
    secretAccessKey: c.secretAccessKey,
    region: "auto",
    amzDate,
  });
  delete headers.host; // fetch sets it
  const res = await fetch(`${c.endpoint}${path}${qs ? `?${qs}` : ""}`, { method, headers, body: body || undefined });
  if (!res.ok && !(method === "DELETE" && res.status === 404)) {
    throw new Error(`${c.label || "Photo storage"} answered ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
  }
  return res;
}

/** Every stored object under a prefix: [{ key, lastModified, size }] (R2 only). */
export async function listImages(prefix, c = r2()) {
  const out = [];
  let token = null;
  do {
    const res = await r2Request("GET", null, null, null, { "list-type": "2", prefix, ...(token ? { "continuation-token": token } : {}) }, null, c);
    const xml = await res.text();
    for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const key = m[1].match(/<Key>([\s\S]*?)<\/Key>/)?.[1];
      const lm = m[1].match(/<LastModified>([\s\S]*?)<\/LastModified>/)?.[1];
      if (key) out.push({ key: key.replace(/&amp;/g, "&"), lastModified: lm ? new Date(lm) : new Date(), size: Number(m[1].match(/<Size>(\d+)<\/Size>/)?.[1]) || 0 });
    }
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/)?.[1] : null;
  } while (token);
  return out;
}

/**
 * Nightly: delete uploaded offer photos that never became part of a sent
 * offer (removed or abandoned drafts) once they are a day old.
 * `inUse` is a Set of photo URLs still used by offers.
 */
export async function deleteUnusedOfferPhotos(inUse, olderThanMs = 24 * 3_600_000, prefix = "offers/") {
  if (!r2()) {
    if (!cloudinaryConfigured()) return { checked: 0, deleted: 0 };
    // Photos kept on Cloudinary: compare by their public id, so a different version number in a URL can never make a photo in use look unused.
    const used = new Set([...inUse].map((u) => publicIdFromUrl(u)).filter(Boolean));
    const cut = Date.now() - olderThanMs;
    const list = await listPublicIds(`review-booster/${prefix}`);
    const unused = list.filter((o) => o.createdAt.getTime() < cut && !used.has(o.publicId) && /^review-booster\/(?:offers|deals|shopfront)\/[a-f0-9]{24}\//.test(o.publicId));
    // Same safety valve as on R2: if most of it looks unused, the database list is probably wrong. Delete nothing.
    if (unused.length >= 10 && unused.length > list.length / 2) return { checked: list.length, deleted: 0, skipped: unused.length, reason: "too many look unused" };
    let gone = 0;
    for (const o of unused) {
      try {
        if (await cloudinaryDestroy(`https://res.cloudinary.com/${process.env.CLOUDINARY_CLOUD_NAME}/image/upload/${o.publicId}.jpg`)) gone += 1;
      } catch (err) {
        console.error("[images] sweep delete failed", err?.message); // carry on with the rest
      }
    }
    return { checked: list.length, deleted: gone };
  }
  const cutoff = Date.now() - olderThanMs;
  // Compare by the file's place in the bucket (folder/shop/name), not by the full URL: a changed or mistyped R2_PUBLIC_URL must never make photos in use look unused.
  const used = new Set([...inUse].map(bucketKey).filter(Boolean).flatMap((k) => [k, thumbKey(k)].filter(Boolean))); // a photo's small copy is in use as long as the photo is
  const all = await listImages(prefix);
  const unused = all.filter((o) => o.lastModified.getTime() < cutoff && !used.has(o.key) && PHOTO_KEY.test(o.key));
  // Safety valve: if most of the bucket looks unused, the database list is probably wrong or empty. Delete nothing and say so.
  const photos = (list) => list.filter((o) => !isThumbKey(o.key)).length; // a photo and its small copy are one photo here
  if (photos(unused) >= 10 && photos(unused) > photos(all) / 2) return { checked: all.length, deleted: 0, skipped: unused.length, reason: "too many look unused" };
  let deleted = 0;
  for (const o of unused) {
    try {
      await r2Request("DELETE", o.key);
      deleted += 1;
    } catch (err) {
      console.error("[images] sweep delete failed", err?.message); // carry on with the rest; tomorrow's run retries
    }
  }
  return { checked: all.length, deleted };
}

/** Store a photo; returns its public URL. `key` like "offers/<shopId>/<name>.jpg". */
export async function putImage(key, bytes, contentType, { immutable = false } = {}) {
  if (r2()) {
    // `immutable`: the name is unique per upload, so phones may keep the photo for a year and never ask again.
    await r2Request("PUT", key, bytes, contentType, null, immutable ? "public, max-age=31536000, immutable" : null);
    return `${r2().publicUrl}/${encodePath(key)}`;
  }
  if (cloudinaryConfigured()) {
    const folder = key.split("/").slice(0, -1).join("/");
    return cloudinaryUpload(new Blob([bytes], { type: contentType }), { folder: `review-booster/${folder}` });
  }
  throw new Error("Photo uploads aren’t set up yet.");
}

/** The R2 key of a URL we created, or null (other URLs are never touched). */
export function keyFromUrl(url) {
  const c = r2();
  if (!c || typeof url !== "string" || !url.startsWith(`${c.publicUrl}/`)) return null;
  let key;
  try {
    key = decodeURIComponent(url.slice(c.publicUrl.length + 1));
  } catch {
    return null;
  }
  // Never a path that climbs out of its folder.
  return PHOTO_KEY.test(key) && !key.split("/").some((p) => p === ".." || p === ".") ? key : null;
}

/** Best-effort delete of a photo we stored (on R2, or on Cloudinary for photos kept there). */
export async function deleteImage(url) {
  const key = keyFromUrl(url);
  if (key) {
    for (const k of [key, thumbKey(key)].filter(Boolean)) await r2Request("DELETE", k).catch((err) => console.error("[images] delete failed", err?.message));
    return;
  }
  if (cloudinaryConfigured() && publicIdFromUrl(url)) await cloudinaryDestroy(url).catch((err) => console.error("[images] cloudinary delete failed", err?.message));
}

/**
 * Delete a shop logo we stored, unless another shop than `shopId` shows the same picture. An outside address the admin pasted is never touched.
 * Tried three times: no nightly sweep looks at logos.
 */
export async function deleteLogo(url, shopId) {
  const c = r2();
  const key = c && typeof url === "string" && url.startsWith(`${c.publicUrl}/`) ? url.slice(c.publicUrl.length + 1) : null;
  const ours = key ? LOGO_KEY.test(key) : cloudinaryConfigured() && logoIdFromUrl(url);
  if (!ours || (await Shop.exists({ logoUrl: url, _id: { $ne: shopId } }))) return;
  for (let i = 1; i <= 3; i++) {
    try {
      return void (await (key ? r2Request("DELETE", key) : cloudinaryDestroy(url, logoIdFromUrl)));
    } catch (err) {
      console.error("[images] logo delete failed", err?.message);
      if (i < 3) await new Promise((r) => setTimeout(r, 300 * i));
    }
  }
}

/** Whether a URL is one of this shop's uploaded offer photos (so owners can't point offers at any image). */
export function isShopOfferImage(url, shopId, folder = "offers") {
  if (typeof url !== "string" || !url) return false;
  if (!/^[a-f0-9]{24}$/i.test(String(shopId))) return false;
  let u;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.search || u.hash || u.username || u.password) return false;
  // One plain file name in the shop's own folder: no "..", no encoded slashes, nothing else.
  const FILE = "[A-Za-z0-9._-]+";
  const c = r2();
  if (c) {
    const base = new URL(c.publicUrl);
    return u.origin === base.origin && new RegExp(`^${base.pathname.replace(/\/$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/${folder}/${shopId}/${FILE}$`).test(u.pathname) && !u.pathname.includes("..");
  }
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (u.protocol !== "https:" || u.hostname !== "res.cloudinary.com") return false;
  if (cloud && !u.pathname.startsWith(`/${cloud}/`)) return false;
  return new RegExp(`^/[A-Za-z0-9_-]+/image/upload/(?:[A-Za-z0-9_,.-]+/)*review-booster/${folder}/${shopId}/${FILE}$`).test(u.pathname) && !u.pathname.includes("..");
}
