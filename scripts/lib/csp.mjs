/**
 * Production Content-Security-Policy `connect-src` for the static web app.
 *
 * The browser fetches only from the app itself, the QIE RPC endpoints the wallet config uses
 * (apps/web/src/lib/wagmi.ts: the configured RPC plus the Mainnet fallbacks) and the COTALLY API.
 * Wallet extensions make their own requests outside the page, so they are not listed.
 */
export const MAINNET_RPC_DEFAULT = "https://rpc1mainnet.qie.digital/";
export const MAINNET_RPC_FALLBACKS = ["https://rpc2mainnet.qie.digital/", "https://rpc3mainnet.qie.digital/"];
export const TESTNET_RPC_DEFAULT = "https://rpc1testnet.qie.digital/";

function origin(url, label) {
  let u;
  try {
    u = new URL(url);
  } catch {
    throw new Error(`${label} is not a valid URL: ${url}`);
  }
  if (u.protocol !== "https:") throw new Error(`${label} must use https in production: ${url}`);
  return u.origin;
}

/** @param {{ apiBaseUrl?: string, mainnetRpcUrl?: string, testnetRpcUrl?: string, testnet?: boolean }} o */
export function productionConnectSrc(o) {
  const list = ["'self'", origin(o.mainnetRpcUrl || MAINNET_RPC_DEFAULT, "Mainnet RPC")];
  for (const u of MAINNET_RPC_FALLBACKS) list.push(origin(u, "Mainnet fallback RPC"));
  if (o.testnet) list.push(origin(o.testnetRpcUrl || TESTNET_RPC_DEFAULT, "Testnet RPC"));
  if (o.apiBaseUrl) list.push(origin(o.apiBaseUrl, "API base URL"));
  return [...new Set(list)].join(" ");
}

/** Replace the connect-src directive in a Cloudflare Pages _headers file. Exactly one must exist. */
export function withConnectSrc(headersText, connectSrc) {
  const re = /connect-src [^;\n]*/g;
  const found = headersText.match(re) ?? [];
  if (found.length !== 1) throw new Error(`expected exactly one connect-src directive in _headers, found ${found.length}`);
  return headersText.replace(re, `connect-src ${connectSrc}`);
}
