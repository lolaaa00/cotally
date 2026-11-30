"use client";
import { useEffect, useRef, useState } from "react";

/**
 * The Collective Engine — COTALLY's signature 3D object.
 *
 * The brand mark as a sculpture: a standing ring made of one segment per unit on a lacquered pedestal.
 * Unfunded segments are clear glass; each funded unit flies in as lacquered aubergine and locks into place.
 * The core glows lilac while funding and turns citrus when a price tier is unlocked.
 *
 * three.js is imported dynamically, so it never enters the main bundle; the scene pauses off-screen,
 * renders a single still frame for reduced motion, and falls back to SVG without WebGL.
 */
export type EngineProps = {
  units: number;
  maxUnits: number;
  /** 0 = deposit price, 1 = first tier unlocked, 2 = second tier, … */
  tierIndex: number;
  className?: string;
  label?: string;
  /** Where the sculpture sits in the frame on wide screens. */
  framing?: "right" | "center";
};

export function CollectiveEngine(props: EngineProps) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ update: (u: number, t: number) => void; dispose: () => void } | null>(null);
  const [fallback, setFallback] = useState(false);
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    let cancelled = false;
    const el = host.current;
    if (!el) return;
    const probe = document.createElement("canvas");
    const gl = (probe.getContext("webgl2") || probe.getContext("webgl")) as WebGLRenderingContext | null;
    // A software rasteriser (no GPU) would render the scene on the CPU every frame and starve the page,
    // so those browsers get the static SVG instead.
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    const renderer = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "") : "";
    const software = /swiftshader|llvmpipe|softpipe|software|basic render driver/i.test(renderer);
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    if (!gl || software) {
      // Deferred so the fallback swaps in after mount without a synchronous re-render inside the effect.
      queueMicrotask(() => !cancelled && setFallback(true));
      return () => {
        cancelled = true;
      };
    }
    import("./collective-engine-scene").then(({ mountEngine }) => {
      if (cancelled || !host.current) return;
      api.current = mountEngine(host.current, latest.current);
    });
    return () => {
      cancelled = true;
      api.current?.dispose();
      api.current = null;
    };
  }, []);

  useEffect(() => {
    api.current?.update(props.units, props.tierIndex);
  }, [props.units, props.tierIndex]);

  return (
    <div ref={host} className={props.className} role="img" aria-label={props.label ?? `${props.units} of ${props.maxUnits} units funded`}>
      {fallback ? (
        <div className={`flex h-full w-full items-center justify-center p-8 ${props.framing === "right" ? "lg:justify-end lg:pr-[8%]" : ""}`}>
          <div className="aspect-square h-full max-h-[520px] max-w-full lg:max-h-[min(60vh,560px)]"><EngineFallback {...props} /></div>
        </div>
      ) : null}
    </div>
  );
}

function EngineFallback({ units, maxUnits, tierIndex }: EngineProps) {
  const n = Math.max(1, maxUnits);
  const gap = 0.1;
  const seg = (2 * Math.PI) / n;
  const arc = (i: number) => {
    const a0 = -Math.PI / 2 + i * seg + gap / 2;
    const a1 = a0 + seg - gap;
    const p = (a: number, r: number) => `${200 + r * Math.cos(a)} ${200 + r * Math.sin(a)}`;
    return `M ${p(a0, 120)} A 120 120 0 0 1 ${p(a1, 120)}`;
  };
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <path key={i} d={arc(i)} fill="none" strokeLinecap="butt" strokeWidth={24} stroke={i < units ? "#4a3166" : "rgb(247 245 239 / 0.12)"} />
      ))}
      <circle cx={200} cy={200} r={40} fill={tierIndex > 0 ? "#d8f36a" : "#b8a4f7"} opacity={0.9} />
    </svg>
  );
}
