/**
 * Minimal bounded JSON-RPC client. Each call is one Worker subrequest; callers budget them.
 * Transient failures (network, 429, 5xx, timeout) are retried with backoff; JSON-RPC errors are not.
 */
export type RpcBlock = { number: string; hash: string; timestamp: string; parentHash: string };
export type RpcLog = {
  address: string;
  topics: string[];
  data: string;
  blockNumber: string;
  blockHash: string;
  transactionHash: string;
  logIndex: string;
  removed?: boolean;
};
export type RpcReceipt = { status: string; blockHash: string; blockNumber: string; transactionHash: string; logs: RpcLog[] };

export interface Rpc {
  chainId(): Promise<number>;
  blockNumber(): Promise<bigint>;
  getBlock(n: bigint): Promise<RpcBlock | null>;
  getLogs(address: string, from: bigint, to: bigint): Promise<RpcLog[]>;
  getReceipt(hash: string): Promise<RpcReceipt | null>;
  call(to: string, data: string, blockTag?: bigint | "latest"): Promise<string>;
  readonly subrequests: number;
}

export class RpcError extends Error {
  constructor(
    message: string,
    readonly transient: boolean,
    readonly code?: number,
  ) {
    super(message);
    this.name = "RpcError";
  }
}

const hex = (n: bigint) => `0x${n.toString(16)}`;

export function createRpc(url: string, opts: { timeoutMs?: number; retries?: number; fetchFn?: typeof fetch } = {}): Rpc {
  const timeoutMs = opts.timeoutMs ?? 8000;
  const retries = opts.retries ?? 2;
  const doFetch = opts.fetchFn ?? fetch;
  let count = 0;
  let id = 0;

  async function request<T>(method: string, params: unknown[]): Promise<T> {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, 200 * 2 ** (attempt - 1)));
      count++;
      try {
        const res = await doFetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (res.status === 429 || res.status >= 500) {
          lastErr = new RpcError(`${method}: HTTP ${res.status}`, true, res.status);
          continue;
        }
        if (!res.ok) throw new RpcError(`${method}: HTTP ${res.status}`, false, res.status);
        const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
        if (body.error) throw new RpcError(`${method}: ${body.error.message}`, false, body.error.code);
        return body.result as T;
      } catch (e) {
        if (e instanceof RpcError && !e.transient) throw e;
        lastErr = e instanceof RpcError ? e : new RpcError(`${method}: ${e instanceof Error ? e.message : "network error"}`, true);
      }
    }
    throw lastErr instanceof RpcError ? lastErr : new RpcError(`${method}: failed`, true);
  }

  return {
    get subrequests() {
      return count;
    },
    chainId: async () => Number(BigInt(await request<string>("eth_chainId", []))),
    blockNumber: async () => BigInt(await request<string>("eth_blockNumber", [])),
    getBlock: (n) => request<RpcBlock | null>("eth_getBlockByNumber", [hex(n), false]),
    getLogs: (address, from, to) => request<RpcLog[]>("eth_getLogs", [{ address, fromBlock: hex(from), toBlock: hex(to) }]),
    getReceipt: (hash) => request<RpcReceipt | null>("eth_getTransactionReceipt", [hash]),
    call: (to, data, blockTag = "latest") => request<string>("eth_call", [{ to, data }, blockTag === "latest" ? "latest" : hex(blockTag)]),
  };
}
