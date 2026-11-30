// Run: node --test scripts/lib/csp.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { productionConnectSrc, withConnectSrc } from "./csp.mjs";

const API = "https://cotally-api-mainnet.ayoolarachi.workers.dev";

test("production connect-src lists exact origins only", () => {
  const src = productionConnectSrc({ apiBaseUrl: API });
  assert.equal(src, `'self' https://rpc1mainnet.qie.digital https://rpc2mainnet.qie.digital https://rpc3mainnet.qie.digital ${API}`);
  assert.doesNotMatch(src, /\*/);
  assert.doesNotMatch(src, /127\.0\.0\.1|localhost|http:\/\//);
});

test("an RPC override and the Testnet RPC are honoured; duplicates are removed", () => {
  const src = productionConnectSrc({ apiBaseUrl: `${API}/`, mainnetRpcUrl: "https://rpc2mainnet.qie.digital/", testnet: true });
  assert.equal(src, `'self' https://rpc2mainnet.qie.digital https://rpc3mainnet.qie.digital https://rpc1testnet.qie.digital ${API}`);
});

test("no API configured: the site reads the chain only", () => {
  assert.equal(productionConnectSrc({}), "'self' https://rpc1mainnet.qie.digital https://rpc2mainnet.qie.digital https://rpc3mainnet.qie.digital");
});

test("insecure or malformed URLs are refused", () => {
  assert.throws(() => productionConnectSrc({ apiBaseUrl: "http://localhost:8787" }), /https/);
  assert.throws(() => productionConnectSrc({ apiBaseUrl: "not a url" }), /valid URL/);
});

test("the real _headers file has one connect-src, and only it changes", () => {
  const original = readFileSync(new URL("../../apps/web/public/_headers", import.meta.url), "utf8");
  const out = withConnectSrc(original, productionConnectSrc({ apiBaseUrl: API }));
  assert.match(out, /connect-src 'self' https:\/\/rpc1mainnet\.qie\.digital https:\/\/rpc2mainnet\.qie\.digital https:\/\/rpc3mainnet\.qie\.digital https:\/\/cotally-api-mainnet\.ayoolarachi\.workers\.dev;/);
  assert.equal(out.replace(/connect-src [^;\n]*/, ""), original.replace(/connect-src [^;\n]*/, ""));
  assert.throws(() => withConnectSrc("Content-Security-Policy: default-src 'self'", "x"), /exactly one/);
});
