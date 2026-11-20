import { createApp } from "./app.js";
import { loadConfig, type Bindings } from "./env.js";
import { createRpc } from "./rpc.js";
import { runIndexer } from "./indexer.js";

const app = createApp();

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Bindings, ctx: ExecutionContext) {
    const cfg = loadConfig(env);
    const rpc = createRpc(cfg.rpcUrl, { retries: 2, timeoutMs: 8000 });
    ctx.waitUntil(
      runIndexer(env.DB, cfg, rpc).then((r) =>
        // Structured log without secrets.
        console.log(JSON.stringify({ level: "info", msg: "indexer run", chainId: cfg.chainId, ...r })),
      ),
    );
  },
} satisfies ExportedHandler<Bindings>;
