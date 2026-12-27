// Draws the link picture and the icons from the logo into src/public/.
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright"), root = join(dirname(fileURLToPath(import.meta.url)), "../.."), pub = join(root, "src/public");
const types = { ".html": "text/html", ".js": "text/javascript", ".woff2": "font/woff2" };
const server = createServer(async (q, r) => { try { const p = normalize(new URL(q.url, "http://x").pathname), b = await readFile(join(root, p)); r.writeHead(200, { "content-type": types[extname(p)] || "application/octet-stream" }); r.end(b); } catch { r.writeHead(404); r.end(); } });
await new Promise(ok => server.listen(0, "127.0.0.1", ok));
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(`http://127.0.0.1:${server.address().port}/scripts/media/page.html?../still/og`); await page.waitForFunction(() => window.ready);
await page.screenshot({ path: join(pub, "og.png") });
const logo = await readFile(join(pub, "favicon.svg"), "utf8"), icon = async n => {
  await page.setViewportSize({ width: n, height: n }); await page.setContent(`<style>body{margin:0;background:#000}svg{display:block;width:${n}px;height:${n}px}</style>${logo}`);
  return page.screenshot();
};
for (const [n, f] of [[180, "apple-touch-icon.png"], [192, "icon-192.png"], [512, "icon-512.png"]]) await writeFile(join(pub, f), await icon(n));
const png = await icon(48), head = Buffer.alloc(22); // .ico with one PNG inside
head.writeUInt16LE(1, 2); head.writeUInt16LE(1, 4); head[6] = head[7] = 48; head.writeUInt16LE(1, 10); head.writeUInt16LE(32, 12); head.writeUInt32LE(png.length, 14); head.writeUInt32LE(22, 18);
await writeFile(join(pub, "favicon.ico"), Buffer.concat([head, png]));
await browser.close(); server.close();
