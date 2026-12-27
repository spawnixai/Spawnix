// Local server for dist/. With --watch it builds again when src/ changes.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { watch } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "./build.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."), dist = join(root, "dist");
const port = Number(process.env.PORT || 4173);
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8" };

await build({ base: "" });
if (process.argv.includes("--watch")) {
  let timer;
  watch(join(root, "src"), { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => build({ base: "" }).then(r => console.log(`Rebuilt ${r.pages} pages`), console.error), 120);
  });
}

createServer(async (req, res) => {
  const send = (code, file, body) => { res.writeHead(code, { "content-type": types[extname(file)] || "application/octet-stream" }); res.end(body); };
  try {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
    const file = join(dist, extname(path) ? path : join(path, "index.html"));
    if (!file.startsWith(dist)) throw new Error("outside dist");
    send(200, file, await readFile(file));
  } catch {
    send(404, "404.html", await readFile(join(dist, "404.html")).catch(() => "Not found"));
  }
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
