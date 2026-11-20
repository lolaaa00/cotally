import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  { ignores: [".next/**", "out/**", "next-env.d.ts"] },
  {
    rules: {
      // External, merchant-supplied images are intentionally not optimised (static export, unverified hosts).
      "@next/next/no-img-element": "off",
    },
  },
];
export default config;
