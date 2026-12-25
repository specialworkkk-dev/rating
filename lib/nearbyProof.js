// "14 people asked for directions today": shown only when the number is big enough to mean something, so it is never made to look busy.
// Plain functions, no imports, so tests can use them.

export const MIN_GOING = 3; // fewer than this many direction requests today: say nothing
export const MIN_POPULAR = 5; // directions + calls today for the "Popular today" badge

/** What goes on a shop card: { going } when enough people asked for directions, { popular: true } when many did anything. Otherwise {}. */
export function proofFields(directions = 0, calls = 0) {
  const d = Number(directions) || 0;
  const c = Number(calls) || 0;
  return { ...(d >= MIN_GOING ? { going: d } : {}), ...(d + c >= MIN_POPULAR ? { popular: true } : {}) };
}
