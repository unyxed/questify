/** A ring that fills as `fraction` (0 to 1) of the current level is earned. Colors come from tokens. */
export function XpRing(props: { fraction: number; size?: number; strokeWidth?: number }) {
  const size = props.size ?? 30;
  const stroke = props.strokeWidth ?? 3;
  const r = size / 2 - stroke;
  const circumference = 2 * Math.PI * r;
  const fraction = Math.min(1, Math.max(0, Number.isFinite(props.fraction) ? props.fraction : 0));
  const center = size / 2;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${String(size)} ${String(size)}`}
      aria-hidden="true"
    >
      <circle cx={center} cy={center} r={r} className="ring-track" strokeWidth={stroke} />
      <circle
        cx={center}
        cy={center}
        r={r}
        className="ring-fill"
        strokeWidth={stroke}
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - fraction)}
        transform={`rotate(-90 ${String(center)} ${String(center)})`}
      />
    </svg>
  );
}
