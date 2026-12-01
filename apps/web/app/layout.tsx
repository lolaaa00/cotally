import type { Metadata, Viewport } from "next";
import { Instrument_Serif, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { SiteHeader, SiteFooter } from "@/components/site-header";

export const metadata: Metadata = {
  title: { default: "COTALLY · Together, we buy better.", template: "%s · COTALLY" },
  description: "Collective purchasing on QIE: merchants publish discount schedules checked for economic cliffs, buyers unlock one uniform price, and the contract pays exact proceeds, rebates and refunds.",
};

// Fonts are downloaded at build time and served from this site (the CSP allows only 'self').
const display = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-instrument-serif", display: "swap" });
const sans = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", display: "swap" });

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f5ef" },
    { media: "(prefers-color-scheme: dark)", color: "#17121c" },
  ],
};

/*
 * Runs before first paint.
 * Theme: follow the system setting, including changes while the page is open.
 * Reveals: hide not-yet-revealed content only when JavaScript runs and motion is allowed; if the app has not
 * started revealing within 6 s (for example, the bundle failed to load), show everything.
 */
const themeScript = `try{var d=document.documentElement,m=window.matchMedia('(prefers-color-scheme: dark)'),t=function(){d.classList.toggle('dark',m.matches)};t();if(m.addEventListener)m.addEventListener('change',t);if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){d.classList.add('js-reveal');setTimeout(function(){if(!d.dataset.revealReady)d.classList.remove('js-reveal')},6000)}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="cot min-h-dvh overflow-x-clip bg-background text-foreground">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
          Skip to content
        </a>
        <Providers>
          <SiteHeader />
          <main id="main" className="mx-auto w-full max-w-[1240px] px-5 py-10 sm:px-8 sm:py-14">
            {children}
          </main>
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
