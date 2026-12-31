// Where automatic backups are kept: a PRIVATE Cloudflare R2 bucket of their own, never the photo bucket (everybody can open that one).
//   R2_BACKUP_BUCKET             the bucket's name; without it there are no automatic backups
//   R2_BACKUP_ACCESS_KEY_ID, R2_BACKUP_SECRET_ACCESS_KEY   optional: when the photo keys (R2_ACCESS_KEY_ID...) may not write to that bucket
// The account (R2_ACCOUNT_ID) is the one of the photos.
const val = (k) => (process.env[k] || "").trim();

/** { bucket, host, ... }, { problem: "..." } when a setting is missing or unsafe, or null when automatic backups are not set up. */
export function backupBucket() {
  const bucket = val("R2_BACKUP_BUCKET");
  if (!bucket) return null;
  if (bucket === val("R2_BUCKET")) return { problem: "R2_BACKUP_BUCKET is the photo bucket, which everybody can open. Make a separate private bucket for backups." };
  const own = Boolean(val("R2_BACKUP_ACCESS_KEY_ID") || val("R2_BACKUP_SECRET_ACCESS_KEY"));
  const accessKeyId = val(own ? "R2_BACKUP_ACCESS_KEY_ID" : "R2_ACCESS_KEY_ID");
  const secretAccessKey = val(own ? "R2_BACKUP_SECRET_ACCESS_KEY" : "R2_SECRET_ACCESS_KEY");
  if (!accessKeyId || !secretAccessKey || !(val("R2_ACCOUNT_ID") || val("R2_ENDPOINT"))) return { problem: "R2_BACKUP_BUCKET is set, but the R2 account or its keys are missing in Vercel." };
  const endpoint = (val("R2_ENDPOINT") || `https://${val("R2_ACCOUNT_ID")}.r2.cloudflarestorage.com`).replace(/\/+$/, "");
  return { label: "Backup storage", bucket, endpoint, host: new URL(endpoint).host, accessKeyId, secretAccessKey };
}
export const backupStoreReady = () => Boolean(backupBucket());
