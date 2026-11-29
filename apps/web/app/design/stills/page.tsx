import type { Metadata } from "next";
import { StillsCanvas } from "@/design/stills/stills-canvas";

export const metadata: Metadata = { title: "Category stills (dev)", robots: { index: false, follow: false } };

/** Development tool: renders the category studio stills that are saved to /public/art. Not linked. */
export default function Stills() {
  return <StillsCanvas />;
}
