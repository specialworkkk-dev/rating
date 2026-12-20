// Plain function (no imports) so tests can use it.
/**
 * The part of an address that identifies one network: the whole address for IPv4, the first 4 groups
 * (the /64 that one home or server controls) for IPv6, so one machine can't dodge a limit by hopping
 * between billions of addresses.
 */
export function ipGroup(ip) {
  const s = String(ip || "");
  if (!s.includes(":") || s.includes(".") || /^::ffff:/i.test(s)) return s; // IPv4 (or IPv4-mapped, in either form) or unknown
  const [head] = s.split("%");
  const [left, right = ""] = head.split("::");
  const l = left ? left.split(":") : [];
  const r = right ? right.split(":") : [];
  const groups = head.includes("::") ? [...l, ...Array(Math.max(0, 8 - l.length - r.length)).fill("0"), ...r] : l;
  return groups.slice(0, 4).map((g) => g.toLowerCase().replace(/^0+(?=.)/, "")).join(":");
}
