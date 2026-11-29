import type { Metadata } from "next";
import { Instrument_Serif, Geist, Geist_Mono } from "next/font/google";
import "@/design/cotally.css";

// Fonts are downloaded at build time and served from this site (the CSP allows only 'self').
const display = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-instrument-serif", display: "swap" });
const sans = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const metadata: Metadata = {
  title: "Design system preview",
  robots: { index: false, follow: false },
};

export default function DesignLayout({ children }: { children: React.ReactNode }) {
  // Full-bleed: break out of the root layout's centred container so sections run edge to edge.
  return <div className={`cot relative left-1/2 -my-8 w-screen -translate-x-1/2 overflow-x-clip ${display.variable} ${sans.variable} ${mono.variable}`}>{children}</div>;
}
