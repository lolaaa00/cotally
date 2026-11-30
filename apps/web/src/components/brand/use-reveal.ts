"use client";
import { useEffect, type RefObject } from "react";

/** Adds .is-in to [data-reveal], .line-mask and .draw elements inside `root` as they enter the viewport. */
export function useReveal(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const targets = el.querySelectorAll<HTMLElement>("[data-reveal], .line-mask, .draw, [data-reveal-group]");
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      targets.forEach((t) => t.classList.add("is-in"));
      return;
    }
    // Anything already on screen at load reveals now rather than waiting for an observer callback.
    const vh = window.innerHeight;
    const pending: HTMLElement[] = [];
    targets.forEach((t) => {
      const r = t.getBoundingClientRect();
      if (r.top < vh && r.bottom > 0) t.classList.add("is-in");
      else pending.push(t);
    });
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.15 },
    );
    pending.forEach((t) => io.observe(t));
    return () => io.disconnect();
  }, [root]);
}
