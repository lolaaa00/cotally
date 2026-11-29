"use client";
import { useEffect, useRef } from "react";
import type { StillCategory } from "./category-still-scene";

export function StillsCanvas() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const c = (new URLSearchParams(window.location.search).get("c") ?? "workshop") as StillCategory;
    let done = false;
    import("./category-still-scene").then(({ renderStill }) => {
      if (!done && host.current) renderStill(host.current, c);
    });
    return () => {
      done = true;
    };
  }, []);
  return <div ref={host} data-testid="still" className="h-[100vh] w-full bg-[#120d17]" />;
}
