import type { Metadata } from "next";


export const metadata: Metadata = {
  title: "Design system preview",
  robots: { index: false, follow: false },
};

export default function DesignLayout({ children }: { children: React.ReactNode }) {
  // Full-bleed: break out of the root layout's centred container so sections run edge to edge.
  return <div className="relative left-1/2 -my-10 w-screen -translate-x-1/2 overflow-x-clip sm:-my-14">{children}</div>;
}
