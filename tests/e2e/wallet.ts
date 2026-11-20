import type { Page } from "@playwright/test";

/**
 * Deterministic injected EIP-1193 test wallet announced via EIP-6963. It forwards requests to the local
 * Hardhat node, whose dev accounts are unlocked (so eth_sendTransaction / personal_sign work without keys
 * in the browser). This proves app logic against a real EVM — it is NOT evidence of QIE Wallet compatibility.
 */
export type WalletOpts = { rpcUrl: string; account: string; chainId?: number };

export async function installWallet(page: Page, opts: WalletOpts) {
  await page.addInitScript((o) => {
    const listeners: Record<string, ((x: unknown) => void)[]> = {};
    const persisted = sessionStorage.getItem("e2e-wallet");
    const state = { chainId: persisted ? 31337 : (o.chainId ?? 31337), account: o.account, connected: Boolean(persisted), rejectNext: null as null | string, sent: [] as string[] };
    const emit = (ev: string, v: unknown) => (listeners[ev] ?? []).forEach((f) => f(v));
    const rpc = async (method: string, params: unknown[] = []) => {
      const res = await fetch(o.rpcUrl, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }) });
      const j = await res.json();
      if (j.error) throw Object.assign(new Error(j.error.message), { code: j.error.code, data: j.error.data });
      return j.result;
    };
    const reject = () => Object.assign(new Error("User rejected the request."), { code: 4001 });
    const provider = {
      isE2E: true,
      async request({ method, params }: { method: string; params?: unknown[] }) {
        if (state.rejectNext && (state.rejectNext === method || state.rejectNext === "*")) {
          state.rejectNext = null;
          throw reject();
        }
        switch (method) {
          case "eth_requestAccounts":
            state.connected = true;
            sessionStorage.setItem("e2e-wallet", "1");
            return [state.account];
          case "eth_accounts":
            return state.connected ? [state.account] : [];
          case "eth_chainId":
            return `0x${state.chainId.toString(16)}`;
          case "net_version":
            return String(state.chainId);
          case "wallet_switchEthereumChain": {
            const id = parseInt((params?.[0] as { chainId: string }).chainId, 16);
            if (id !== 31337) throw Object.assign(new Error("Unrecognized chain"), { code: 4902 });
            state.chainId = id;
            emit("chainChanged", `0x${id.toString(16)}`);
            return null;
          }
          case "wallet_addEthereumChain":
            return null;
          case "wallet_requestPermissions":
          case "wallet_revokePermissions":
            return [];
          case "eth_sendTransaction": {
            if (state.chainId !== 31337) throw Object.assign(new Error("wrong chain in test wallet"), { code: 4901 });
            const h = await rpc(method, params);
            state.sent.push(h);
            return h;
          }
          default:
            return rpc(method, params);
        }
      },
      on(ev: string, f: (x: unknown) => void) {
        (listeners[ev] ??= []).push(f);
      },
      removeListener(ev: string, f: (x: unknown) => void) {
        listeners[ev] = (listeners[ev] ?? []).filter((x) => x !== f);
      },
    };
    const w = window as unknown as Record<string, unknown>;
    w.__e2eWallet = state;
    const info = { uuid: "6a2b9c1e-0000-4000-8000-00000000e2e0", name: "E2E Test Wallet", icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E", rdns: "test.cotally.e2e" };
    const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: Object.freeze({ info, provider }) }));
    window.addEventListener("eip6963:requestProvider", announce);
    announce();
  }, opts);
}

export async function connect(page: Page) {
  await page.getByTestId("connect-wallet").first().click();
  await page.getByTestId("connector-test.cotally.e2e").click();
  await page.getByTestId("wallet-connected").first().waitFor();
}

export async function rejectNext(page: Page, method: string) {
  await page.evaluate((m) => ((window as unknown as { __e2eWallet: { rejectNext: string } }).__e2eWallet.rejectNext = m), method);
}
