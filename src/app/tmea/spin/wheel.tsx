// The prize wheel: brand colors only, the words read outward, and the pointer at the top. Safe in server and client
// components. The colors are fixed (a wheel is a picture), so it looks the same in light and dark.

const TONES = [
  ["#0b3558", "#ffffff"],
  ["#edf3f9", "#0a0a0a"],
  ["#1a5c8f", "#ffffff"],
  ["#ffffff", "#0a0a0a"],
];

/** A long name on two lines, split at the space nearest its middle. */
function lines(name: string): string[] {
  if (name.length <= 13) return [name];
  const spaces = [...name].flatMap((c, i) => (c === " " ? [i] : []));
  if (!spaces.length) return [name];
  const at = spaces.reduce((a, b) => (Math.abs(b - name.length / 2) < Math.abs(a - name.length / 2) ? b : a));
  return [name.slice(0, at), name.slice(at + 1)];
}

/** `win`: the slice at the pointer. `motion`: turning while we wait, or slowing down onto `win`. */
export function Wheel({ items, win, motion, dim = false, className = "" }: { items: string[]; win?: number; motion?: "turn" | "land"; dim?: boolean; className?: string }) {
  const n = items.length;
  if (!n) return null;
  const a = 360 / n;
  const R = 150;
  const at = (deg: number, r: number) => [160 + r * Math.sin((deg * Math.PI) / 180), 166 - r * Math.cos((deg * Math.PI) / 180)].map((v) => v.toFixed(2)).join(" ");
  const rot = win === undefined ? a / 2 : -(win * a);
  return (
    <svg
      role="img"
      aria-label={win === undefined || motion ? `Prize wheel: ${[...new Set(items)].join(", ")}` : `The wheel stopped on ${items[win]}`}
      viewBox="0 0 320 326"
      // A picture, not a control: quieter while we check on a spin.
      opacity={dim ? 0.55 : undefined}
      className={`h-auto w-full max-w-[350px] ${className}`}
      fontFamily="Inter, system-ui, sans-serif"
    >
      <circle cx="160" cy="166" r="156" fill="#071a31" />
      <g className={`prize-wheel ${motion === "turn" ? "prize-wheel-turn" : motion === "land" ? "prize-wheel-land" : ""}`}>
        {items.map((t, i) => {
          const mid = i * a + rot;
          // The last slice sits beside the first one: never the same color.
          const [bg, fg] = TONES[i === n - 1 && n % 4 === 1 ? 2 : i % 4];
          const m = ((mid % 360) + 360) % 360;
          const [x, y] = at(mid, 92).split(" ");
          const words = lines(t);
          const size = Math.min(15, 200 / Math.max(...words.map((w) => w.length)), words.length > 1 ? (2.6 * 92) / n : 99);
          return (
            <g key={i}>
              <path d={n === 1 ? `M160 16A${R} ${R} 0 1 1 159.9 16Z` : `M160 166L${at(mid - a / 2, R)}A${R} ${R} 0 0 1 ${at(mid + a / 2, R)}Z`} fill={bg} stroke="#071a31" strokeWidth="2" />
              <text x={x} y={y} fill={fg} fontSize={size} fontWeight={600} textAnchor="middle" dominantBaseline="central" transform={`rotate(${m > 180 ? m + 90 : m - 90} ${x} ${y})`}>
                {words.length === 1
                  ? t
                  : words.map((w, k) => (
                      <tspan key={k} x={x} dy={k ? "1.15em" : "-0.57em"}>
                        {w}
                      </tspan>
                    ))}
              </text>
            </g>
          );
        })}
      </g>
      <circle cx="160" cy="166" r="24" fill="#ffffff" stroke="#071a31" strokeWidth="6" />
      <path d="M146 2h28l-14 30z" fill="#ffffff" stroke="#071a31" strokeWidth="4" strokeLinejoin="round" />
    </svg>
  );
}
