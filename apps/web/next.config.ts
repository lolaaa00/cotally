import type { NextConfig } from "next";

/**
 * Static export for Cloudflare Pages Free. No SSR, no route handlers, no server actions.
 * Dynamic orders use /order?id=<chainId>:<orderId> on a static shell.
 */
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: false,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
