"use client";
import { useRef, type ReactNode } from "react";
import { useReveal } from "@/components/brand/use-reveal";

/** Wraps a server-rendered section so its [data-reveal], .line-mask and .draw children enter on scroll. */
export function Reveal({ children, className, as: Tag = "section", ...rest }: { children: ReactNode; className?: string; as?: "section" | "div" } & Record<string, unknown>) {
  const ref = useRef<HTMLElement>(null);
  useReveal(ref);
  return (
    <Tag ref={ref as never} className={className} {...rest}>
      {children}
    </Tag>
  );
}
