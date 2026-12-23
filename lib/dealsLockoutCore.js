// The "forgot your password" rule of the products-only (lari wala) sign-in, as plain functions (no database) so tests can use them.
//   * every wrong password is counted, per network and shop;
//   * on the 5th wrong try, and on every wrong try after it, the box is locked for 30 seconds;
//   * from the 5th wrong try on, the owner is shown the admin's help phone number, until the password is typed right once;
//   * the count is forgotten after 15 minutes without a wrong try, and at once when the password is right.

export const LOCK_AFTER = 5;
export const LOCK_SECONDS = 30;
export const KEEP_MINUTES = 15;

/** Should the help phone number be shown? */
export const helpWanted = (fails) => Number(fails) >= LOCK_AFTER;

/** The state after one more wrong try: the new count, and when the lock ends (or null). */
export function afterFail(fails, now = Date.now()) {
  const n = (Number(fails) || 0) + 1;
  return { fails: n, until: n >= LOCK_AFTER ? now + LOCK_SECONDS * 1000 : null };
}

/** Whole seconds still to wait (0 when not locked). */
export const secondsLeft = (until, now = Date.now()) => {
  const t = until instanceof Date ? until.getTime() : Number(until);
  return Number.isFinite(t) && t > now ? Math.ceil((t - now) / 1000) : 0;
};
