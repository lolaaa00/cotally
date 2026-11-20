// Minimal static server for the exported site (mimics Cloudflare Pages: /order -> order.html).
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
const [, , dir = "apps/web/out", portArg = "3000"] = process.argv;
const root = path.resolve(dir);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".txt": "text/plain", ".woff2": "font/woff2" };
async function resolve(p) {
  const clean = path.normalize(decodeURIComponent(p.split("?")[0])).replace(/^(\.\.[/\\])+/, "");
  for (const c of [clean, `${clean}.html`, path.join(clean, "index.html")]) {
    const f = path.join(root, c);
    if (!f.startsWith(root)) return null;
    try { if ((await stat(f)).isFile()) return f; } catch {}
  }
  return null;
}
createServer(async (req, res) => {
  const f = (await resolve(req.url ?? "/")) ?? path.join(root, "404.html");
  try {
    const body = await readFile(f);
    res.writeHead(f.endsWith("404.html") && !req.url?.startsWith("/404") ? 404 : 200, { "content-type": types[path.extname(f)] ?? "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404).end("not found"); }
}).listen(Number(portArg), "127.0.0.1", () => console.log(`serving ${root} on http://127.0.0.1:${portArg}`));
