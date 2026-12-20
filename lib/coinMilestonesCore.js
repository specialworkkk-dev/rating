// Whole-app milestones for the public coin page: "when all shops together pass N scans, play a
// celebration and announce a FIXED bonus burn". Pure rules only (no database), so they are unit-tested.
// The scan total only decides WHEN the celebration plays. The bonus amount is typed by the admin,
// never calculated from scans, and nothing here sends money.
import { CELEBRATION_IDS, MESSAGE_MAX, plainText, TITLE_MAX } from "./coinCelebrations.js";
import { addHttpsIfMissing } from "./urlInput.js";

export const MAX_MILESTONES = 12;
export const MAX_SCANS = 1_000_000_000;
export const MAX_BONUS = 1_000_000_000;

const whole = (v) => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v.replace(/[,\s]/g, "")) : v;
  return typeof n === "number" && Number.isInteger(n) ? n : null;
};

function cleanHttpsUrl(v) {
  if (typeof v !== "string" || !v.trim()) return "";
  const s = addHttpsIfMissing(v);
  if (s.length > 300) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" && !u.username && !u.password && u.hostname.includes(".") ? u.href : null;
  } catch {
    return null;
  }
}

const newId = () => globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 10);

/**
 * Check the list the admin typed. `existing` is what is saved now: a milestone that already
 * happened keeps its date and its scan number (those can't be edited afterwards).
 * Returns { value: [...] } or { error }.
 */
export function cleanMilestones(list, existing = []) {
  if (!Array.isArray(list)) return { error: "Bad request" };
  if (list.length > MAX_MILESTONES) return { error: `At most ${MAX_MILESTONES} milestones` };
  const old = new Map((existing || []).map((m) => [String(m._id), m]));
  const out = [];
  const seenScans = new Set();
  const seenIds = new Set();
  for (let i = 0; i < list.length; i++) {
    const row = list[i];
    const n = i + 1;
    if (!row || typeof row !== "object") return { error: `Milestone ${n}: bad data` };
    // A row is matched by its id; a row with no id (or a stale one) that has the scan number of a goal that
    // already happened is that same goal, so saving twice can never announce it a second time.
    const wanted = whole(row.scans);
    let prev = typeof row.id === "string" ? old.get(row.id) : null;
    if (!prev && wanted != null) prev = (existing || []).find((m) => m.reachedAt && m.scans === wanted && !seenIds.has(String(m._id))) || null;
    const id = prev ? String(prev._id) : newId();
    if (seenIds.has(id)) return { error: `Milestone ${n} is listed twice` };
    seenIds.add(id);

    // A milestone that already happened can't move: its scan number stays.
    const scans = prev?.reachedAt ? prev.scans : whole(row.scans);
    if (scans == null || scans < 1 || scans > MAX_SCANS) return { error: `Milestone ${n}: scans must be a whole number from 1 to ${MAX_SCANS.toLocaleString("en-IN")}` };
    if (seenScans.has(scans)) return { error: `Two milestones have the same number of scans (${scans.toLocaleString("en-IN")})` };
    seenScans.add(scans);

    const title = plainText(row.title, TITLE_MAX);
    if (!title) return { error: `Milestone ${n}: write a title` };
    const message = plainText(row.message, MESSAGE_MAX);
    const kind = CELEBRATION_IDS.includes(row.kind) ? row.kind : null;
    if (!kind) return { error: `Milestone ${n}: choose a celebration` };
    const bonusRbt = row.bonusRbt === "" || row.bonusRbt == null ? 0 : whole(row.bonusRbt);
    if (bonusRbt == null || bonusRbt < 0 || bonusRbt > MAX_BONUS) return { error: `Milestone ${n}: the bonus burn must be a whole number of RBT (0 for none)` };
    const txUrl = cleanHttpsUrl(row.txUrl);
    if (txUrl === null) return { error: `Milestone ${n}: that transaction link doesn’t look right` };

    const m = { _id: id, scans, title, message, kind, bonusRbt, txUrl };
    if (prev?.reachedAt) {
      m.reachedAt = prev.reachedAt;
      m.reachedScans = prev.reachedScans;
    } else if (prev?.pendingAt && prev.scans === scans) {
      m.pendingAt = prev.pendingAt; // still waiting for the admin's approval
      m.pendingScans = prev.pendingScans;
    }
    out.push(m);
  }
  out.sort((a, b) => a.scans - b.scans);
  return { value: out };
}

/** Milestones the total has passed and that have not been announced yet, smallest first. */
export function crossedMilestones(milestones, total) {
  if (!Array.isArray(milestones) || !Number.isFinite(total)) return [];
  return milestones.filter((m) => !m.reachedAt && m.scans <= total).sort((a, b) => a.scans - b.scans);
}

/** What the public page may see: no ids, and an unreached goal shows only its target, title and bonus. */
export function publicMilestones(on, milestones, total) {
  if (!on || !Array.isArray(milestones) || milestones.length === 0) return null;
  return {
    scans: Math.max(0, Math.round(total || 0)),
    goals: [...milestones]
      .sort((a, b) => a.scans - b.scans)
      .map((m) => ({
        scans: m.scans,
        title: m.title,
        bonusRbt: m.bonusRbt || 0,
        reached: Boolean(m.reachedAt),
        reachedAt: m.reachedAt ? new Date(m.reachedAt).toISOString() : null,
        txUrl: m.reachedAt && m.txUrl ? m.txUrl : null,
      })),
  };
}
