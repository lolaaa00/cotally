import { applyD1Migrations, env } from "cloudflare:test";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace -- required shape for Cloudflare.Env augmentation
  namespace Cloudflare {
    interface Env {
      DB: D1Database;
      TEST_MIGRATIONS: { name: string; queries: string[] }[];
    }
  }
}

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
