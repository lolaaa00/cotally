// npm run setup:env — copy env templates without ever overwriting existing files.
import { copyFile, constants } from "node:fs/promises";
import { r } from "./lib/common.mjs";
for (const [from, to] of [[".env.example", ".env"], ["apps/api/.dev.vars.example", "apps/api/.dev.vars"], ["apps/web/.env.example", "apps/web/.env.local"]]) {
  try {
    await copyFile(r(from), r(to), constants.COPYFILE_EXCL);
    console.log(`created ${to} from ${from}`);
  } catch (e) {
    console.log(e.code === "EEXIST" ? `kept existing ${to}` : `skipped ${to}: ${e.message}`);
  }
}
