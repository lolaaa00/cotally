/**
 * A ring of seats for one order: filled seats are funded units (scaled when an order has more units than
 * fit in the ring). The flat sibling of the brand mark, drawn from real order data.
 */
export function SeatRing({ funded, max, className }: { funded: number; max: number; className?: string }) {
  const n = Math.max(3, Math.min(max, 24));
  const filled = max <= 24 ? Math.min(funded, n) : Math.round((Math.min(funded, max) / max) * n);
  const seg = (2 * Math.PI) / n;
  const gap = Math.min(0.16, seg * 0.25);
  const arc = (i: number) => {
    const a0 = -Math.PI / 2 + i * seg + gap / 2;
    const a1 = a0 + seg - gap;
    const p = (a: number) => `${(50 + 40 * Math.cos(a)).toFixed(3)} ${(50 + 40 * Math.sin(a)).toFixed(3)}`;
    return `M ${p(a0)} A 40 40 0 0 1 ${p(a1)}`;
  };
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <path key={i} d={arc(i)} fill="none" strokeWidth={9} strokeLinecap="round" stroke={i < filled ? "#b8a4f7" : "rgb(247 245 239 / 0.14)"} />
      ))}
      <circle cx={50} cy={50} r={13} fill={filled > 0 ? "#d8f36a" : "rgb(247 245 239 / 0.18)"} />
    </svg>
  );
}
