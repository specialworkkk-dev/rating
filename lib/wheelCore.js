// Spin & Win rules shared by the owner's form, the server and the customer's wheel.
// What the winner is shown: a different code each ("auto"), no code at all ("none"), or one code the owner chose ("own").
export const CODE_MODES = ["auto", "none", "own"];
export const OWN_CODE = /^[A-Z0-9-]{3,20}$/;

export const WHEEL = { minPrizes: 3, maxPrizes: 6, maxLabel: 24, maxCount: 500, defaultDays: 7, maxDays: 60 };

export const SAMPLE_PRIZES = [
  { label: "5% off", count: 50 },
  { label: "10% off", count: 30 },
  { label: "15% off", count: 15 },
  { label: "20% off", count: 8 },
  { label: "Free gift", count: 5 },
];

// Prizes can never be tied to ratings or reviews (Google's rules).
export const BAD_PRIZE_WORDS = /\b(reviews?|ratings?|google|stars?)\b/i;

/** Clean the owner's wheel into what is stored, or { error }. Input: { prizes: [{ label, count }], useDays }. */
export function cleanWheel(input) {
  const prizes = Array.isArray(input?.prizes) ? input.prizes : [];
  if (prizes.length < WHEEL.minPrizes || prizes.length > WHEEL.maxPrizes) return { error: `Add ${WHEEL.minPrizes} to ${WHEEL.maxPrizes} prizes to the wheel` };
  const out = [];
  for (const [i, p] of prizes.entries()) {
    const label = typeof p?.label === "string" ? p.label.replace(/\s+/g, " ").trim() : "";
    if (!label) return { error: `Prize ${i + 1} needs a name, e.g. “10% off”` };
    if (label.length > WHEEL.maxLabel) return { error: `Prize names can be up to ${WHEEL.maxLabel} characters` };
    if (BAD_PRIZE_WORDS.test(label)) return { error: "Prizes can’t mention reviews, ratings or Google" };
    const count = Number(p?.count);
    if (!Number.isInteger(count) || count < 1 || count > WHEEL.maxCount) return { error: `“${label}”: how many to give away (1–${WHEEL.maxCount})` };
    out.push({ id: `p${i + 1}`, label, stock: count, total: count });
  }
  const useDays = input?.useDays == null || input.useDays === "" ? WHEEL.defaultDays : Number(input.useDays);
  if (!Number.isInteger(useDays) || useDays < 1 || useDays > WHEEL.maxDays) return { error: `Valid for 1 to ${WHEEL.maxDays} days` };
  const codeMode = CODE_MODES.includes(input?.codeMode) ? input.codeMode : "auto";
  let ownCode;
  if (codeMode === "own") {
    ownCode = typeof input?.ownCode === "string" ? input.ownCode.trim().toUpperCase() : "";
    if (!OWN_CODE.test(ownCode)) return { error: "Your own prize code can use letters, numbers and - (3–20 characters)" };
  }
  return { wheel: { enabled: true, useDays, codeMode, ...(ownCode ? { ownCode } : {}), prizes: out } };
}

/** One prize at random, more likely the more are left. Null when none are left. */
export function pickPrize(prizes, rand = Math.random) {
  const left = (prizes || []).filter((p) => p.stock > 0);
  const total = left.reduce((a, p) => a + p.stock, 0);
  if (!total) return null;
  let r = rand() * total;
  for (const p of left) {
    r -= p.stock;
    if (r < 0) return p;
  }
  return left.at(-1);
}
