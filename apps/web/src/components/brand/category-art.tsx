import { useId } from "react";
import type { PRODUCT_TYPES } from "@cotally/shared";

type Category = (typeof PRODUCT_TYPES)[number];

/**
 * Original fallback artwork per product category, used only when the merchant has not provided an image.
 * Each piece is a gradient field plus a glyph built from many small units joining into one form — the
 * collective idea, drawn per category. Pure SVG: no downloads, scales to any size, honours the seed so
 * neighbouring cards of the same category are not identical.
 */
const PALETTES: Record<Category, [string, string, string]> = {
  workshop: ["#7b5cff", "#d8f36a", "#211b2d"],
  digital_product: ["#3d5afe", "#b8a4f7", "#141019"],
  licence_seat: ["#ff8a6b", "#b8a4f7", "#211b2d"],
  service: ["#23704b", "#d8f36a", "#141019"],
  physical_goods: ["#d8f36a", "#ff8a6b", "#2d2540"],
  other: ["#b8a4f7", "#3d5afe", "#0e0a13"],
};

export const CATEGORY_LABEL: Record<Category, string> = {
  workshop: "Workshop",
  digital_product: "Digital product",
  licence_seat: "Licence",
  service: "Service",
  physical_goods: "Goods",
  other: "Other",
};

function Glyph({ category, ink }: { category: Category; ink: string }) {
  switch (category) {
    case "workshop": {
      // Two rows of seats in an amphitheatre around one stage: a room filling up. The outer row is still
      // partly empty (outlined seats) — the group is growing.
      const row = (n: number, radius: number) =>
        Array.from({ length: n }, (_, i) => {
          const a = Math.PI * (0.1 + (0.8 * i) / (n - 1));
          return [200 - radius * Math.cos(a), 232 - radius * Math.sin(a) * 0.78] as const;
        });
      const inner = row(9, 92);
      const outer = row(13, 138);
      return (
        <g>
          {inner.map(([x, y], i) => (
            <rect key={`i${i}`} x={x - 9} y={y - 9} width={18} height={18} rx={5} fill={ink} opacity={0.85} />
          ))}
          {outer.map(([x, y], i) => (
            <rect key={`o${i}`} x={x - 9} y={y - 9} width={18} height={18} rx={5} fill={i % 3 === 0 ? "none" : ink} stroke={ink} strokeWidth={1.5} opacity={i % 3 === 0 ? 0.6 : 0.5} />
          ))}
          <ellipse cx={200} cy={236} rx={34} ry={10} fill="#d8f36a" />
        </g>
      );
    }
    case "digital_product":
      // Stacked translucent tiles sliding into one frame.
      return (
        <g>
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={118 + i * 18} y={86 + i * 18} width={128} height={128} rx={18} fill={ink} opacity={0.18 + i * 0.16} />
          ))}
          <rect x={172} y={140} width={128} height={128} rx={18} fill="none" stroke="#f7f5ef" strokeWidth={2} opacity={0.8} />
        </g>
      );
    case "licence_seat":
      // Tickets fanned out, one keyline linking them.
      return (
        <g>
          {[-24, -8, 8, 24].map((r, i) => (
            <g key={i} transform={`rotate(${r} 200 230)`}>
              <rect x={150} y={96} width={100} height={150} rx={14} fill={ink} opacity={0.25 + i * 0.15} />
              <circle cx={200} cy={130} r={10} fill="#141019" opacity={0.45} />
            </g>
          ))}
          <path d="M120 270 C 170 240, 230 240, 280 270" stroke="#f7f5ef" strokeWidth={2} fill="none" opacity={0.75} />
        </g>
      );
    case "service":
      // Interlocking rings: people and a provider meeting in the middle.
      return (
        <g fill="none" strokeWidth={14}>
          <circle cx={160} cy={170} r={56} stroke={ink} opacity={0.5} />
          <circle cx={240} cy={170} r={56} stroke={ink} opacity={0.75} />
          <circle cx={200} cy={232} r={56} stroke="#f7f5ef" opacity={0.85} />
        </g>
      );
    case "physical_goods": {
      // Small cubes stacking into a pallet.
      const cubes: [number, number][] = [];
      for (let row = 0; row < 3; row++) for (let col = 0; col < 4 - row; col++) cubes.push([132 + col * 38 + row * 19, 236 - row * 38]);
      return (
        <g>
          {cubes.map(([x, y], i) => (
            <g key={i}>
              <rect x={x} y={y} width={34} height={34} rx={6} fill={ink} opacity={0.4 + (i % 3) * 0.2} />
            </g>
          ))}
          <rect x={118} y={276} width={170} height={8} rx={4} fill="#f7f5ef" opacity={0.7} />
        </g>
      );
    }
    default: {
      // A constellation: scattered dots joined into one shape.
      const pts: [number, number][] = [[130, 220], [168, 150], [214, 196], [262, 128], [286, 214], [226, 262]];
      return (
        <g>
          <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="#f7f5ef" strokeWidth={2} opacity={0.6} />
          {pts.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i === 3 ? 12 : 7} fill={i === 3 ? "#d8f36a" : ink} />
          ))}
        </g>
      );
    }
  }
}

export function CategoryArt({ category, seed = 0, className, title }: { category: Category; seed?: number; className?: string; title?: string }) {
  const id = useId().replace(/:/g, "");
  const [a, b, base] = PALETTES[category] ?? PALETTES.other;
  const shift = (seed * 37) % 60; // gentle per-card variation of the gradient anchors
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <defs>
        <radialGradient id={`${id}a`} cx={`${70 - shift / 3}%`} cy="20%" r="70%">
          <stop offset="0%" stopColor={a} stopOpacity={0.95} />
          <stop offset="100%" stopColor={a} stopOpacity={0} />
        </radialGradient>
        <radialGradient id={`${id}b`} cx={`${15 + shift / 4}%`} cy="90%" r="65%">
          <stop offset="0%" stopColor={b} stopOpacity={0.7} />
          <stop offset="100%" stopColor={b} stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width="400" height="300" fill={base} />
      <rect width="400" height="300" fill={`url(#${id}a)`} />
      <rect width="400" height="300" fill={`url(#${id}b)`} />
      <g transform="translate(0 -40)">
        <Glyph category={category} ink="#f7f5ef" />
      </g>
    </svg>
  );
}
