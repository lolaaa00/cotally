import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function shortAddress(a?: string | null, chars = 4): string {
  if (!a) return "—";
  return `${a.slice(0, 2 + chars)}…${a.slice(-chars)}`;
}

export function formatDateTime(unixSeconds: number | bigint): { local: string; utc: string } {
  const d = new Date(Number(unixSeconds) * 1000);
  return {
    local: d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }),
    utc: d.toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC"),
  };
}

export function relativeTime(unixSeconds: number | bigint, nowMs = Date.now()): string {
  const diff = Number(unixSeconds) * 1000 - nowMs;
  const abs = Math.abs(diff);
  const units: [number, string][] = [[86_400_000, "day"], [3_600_000, "hour"], [60_000, "minute"], [1000, "second"]];
  for (const [ms, name] of units) {
    if (abs >= ms || name === "second") {
      const n = Math.floor(abs / ms);
      const label = `${n} ${name}${n === 1 ? "" : "s"}`;
      return diff >= 0 ? `in ${label}` : `${label} ago`;
    }
  }
  return "now";
}

/** "1 unit", "3 units". */
export function unitCount(n: number | bigint): string {
  return `${n} unit${Number(n) === 1 ? "" : "s"}`;
}
