// One clean line graph for one product: a single line with a soft fill, three grey guide lines, the first / middle / last date,
// and the latest figure written next to the end of the line. Plain SVG drawn on the server (no script needed).
const fmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
export const dayLabel = (key) => fmt.format(new Date(`${key}T00:00:00Z`));

/** A round top for the side scale of a group (so every product in a group is drawn on the same scale). */
export const niceMax = (max) => (max <= 4 ? Math.max(2, Math.ceil(max / 2) * 2) : Math.ceil(max / 4) * 4);

/** values: one number per day in `keys`. `top`: the scale's top (shared by the group). */
export default function TrendChart({ keys, values, top, color, label, width = 300 }) {
  const W = width; // a wider graph is drawn wider (not stretched), so its writing stays the same size as in the small ones
  const H = 135;
  const L = 28;
  const R = 14;
  const T = 14;
  const B = 26;
  const n = keys.length;
  const x = (i) => L + (n === 1 ? (W - L - R) / 2 : (i * (W - L - R)) / (n - 1));
  const y = (v) => T + (H - T - B) * (1 - Math.min(v, top) / top);
  const line = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${x(0).toFixed(1)},${y(0)} ${line} ${x(n - 1).toFixed(1)},${y(0)}`;
  const ticks = [0, top / 2, top].filter((v) => Number.isInteger(v));
  const last = values[n - 1];
  const mid = Math.floor((n - 1) / 2);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="h-auto w-full">
      {ticks.map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={v === 0 ? "#a8a29e" : "#e7e5e4"} strokeWidth="1" />
          <text x={L - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#57534e">{v}</text>
        </g>
      ))}
      {[0, mid, n - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
        <text key={i} x={x(i)} y={H - 7} textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"} fontSize="11" fill="#57534e">{dayLabel(keys[i])}</text>
      ))}
      <polygon points={area} fill={color} opacity="0.12" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(n - 1)} cy={y(last)} r="4.5" fill={color} stroke="#fff" strokeWidth="2" />
      <text x={x(n - 1)} y={Math.max(11, y(last) - 9)} textAnchor="end" fontSize="12" fontWeight="700" fill={color} stroke="#fff" strokeWidth="3" paintOrder="stroke">{last}</text>
    </svg>
  );
}
