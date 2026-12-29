// The "products only" sign-in note: a signed cookie that proves someone typed the password an admin set for ONE shop.
// Pure (node:crypto only) so tests can use it. It lets the holder use the product page of that shop and nothing else.
import { createHmac, timingSafeEqual } from "node:crypto";

export const ACCESS_DAYS = 30;
export const PASSWORD_MIN = 6;
export const cookieName = (slug) => `rb_dl_${slug}`;

const sign = (secret, body) => createHmac("sha256", createHmac("sha256", secret).update("deals-access").digest()).update(body).digest("base64url");

/** `<shopId>.<version>.<expiry ms>.<signature>` */
export function makeToken(secret, shopId, ver, now = Date.now()) {
  const body = `${shopId}.${ver}.${now + ACCESS_DAYS * 86400e3}`;
  return `${body}.${sign(secret, body)}`;
}

/** { shopId, ver, exp } for a genuine, unexpired note; otherwise null. */
export function readToken(secret, token, now = Date.now()) {
  if (typeof token !== "string" || token.length > 200) return null;
  const parts = token.split(".");
  if (parts.length !== 4) return null;
  const [shopId, ver, exp, sig] = parts;
  if (!/^[a-f0-9]{24}$/i.test(shopId) || !/^\d{1,6}$/.test(ver) || !/^\d{10,15}$/.test(exp)) return null;
  const want = Buffer.from(sign(secret, `${shopId}.${ver}.${exp}`));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  if (Number(exp) < now) return null;
  return { shopId, ver: Number(ver), exp: Number(exp) };
}

/** A note in use is made new once it is a few days old, so a vendor who uses the app is never signed out; one left alone for ACCESS_DAYS is. */
export const RENEW_AFTER_DAYS = 3;
export const wantsRenewal = (note, now = Date.now()) => note.exp - now < (ACCESS_DAYS - RENEW_AFTER_DAYS) * 86400e3;

/** What the admin typed as a password: at least 6 characters, and short enough for bcrypt (72 bytes). */
export function checkPassword(v) {
  if (typeof v !== "string") return "Type a password";
  if (v.length < PASSWORD_MIN) return `The password must be at least ${PASSWORD_MIN} characters`;
  if (Buffer.byteLength(v) > 72) return "That password is too long (at most 72 characters)";
  // Passwords everyone tries first: refused, because this page has only one box and no username.
  const low = v.trim().toLowerCase();
  if (/^(.)\1+$/.test(low) || "0123456789012345678901234567890".includes(low) || "9876543210987654321098765432109".includes(low) || ["password", "qwerty", "qwerty123", "abc123", "abcdef", "iloveyou", "welcome", "admin123", "letmein", "111222", "123123", "654321", "112233"].includes(low)) return "That password is too easy to guess. Choose another.";
  return null;
}
