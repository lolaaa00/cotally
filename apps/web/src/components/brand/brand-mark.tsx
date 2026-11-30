/**
 * The COTALLY mark: a ring of ten seats, seven taken, around a citrus core — the flat, 2D echo of the
 * Collective Engine (which itself appears only in the home hero).
 */
export function BrandMark({ className, title }: { className?: string; title?: string }) {
  const n = 10;
  const seg = (2 * Math.PI) / n;
  const gap = 0.16;
  const arc = (i: number) => {
    const a0 = -Math.PI / 2 + i * seg + gap / 2;
    const a1 = a0 + seg - gap;
    // Rounded so server and client produce identical path strings (trig can differ in the last digit).
    const p = (a: number) => `${(16 + 11 * Math.cos(a)).toFixed(3)} ${(16 + 11 * Math.sin(a)).toFixed(3)}`;
    return `M ${p(a0)} A 11 11 0 0 1 ${p(a1)}`;
  };
  return (
    <svg viewBox="0 0 32 32" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {Array.from({ length: n }, (_, i) => (
        <path key={i} d={arc(i)} fill="none" strokeWidth={3.4} strokeLinecap="round" stroke="currentColor" opacity={i < 7 ? 1 : 0.28} />
      ))}
      <circle cx={16} cy={16} r={4.6} fill="#d8f36a" />
    </svg>
  );
}
