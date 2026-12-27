// Renders the 3D scenes of the README to GIF, frame by frame.
//   node scripts/media/render.mjs                 all scenes
//   node scripts/media/render.mjs hero fork       only these
//   node scripts/media/render.mjs --still hero    four still frames, for a quick look
// Needs Playwright with Chromium, and ffmpeg.
import { createServer } from "node:http";
import { execFile } from "node:child_process";
import { mkdir, readFile, readdir, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const { chromium } = createRequire(import.meta.url)("playwright"), run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, "../.."), tmp = join(root, ".media-frames"), outDir = join(root, "docs/media");
const args = process.argv.slice(2), still = args.includes("--still"), pick = args.filter(a => a[0] !== "-");
const scenes = pick.length ? pick : (await readdir(join(here, "scenes"))).map(f => f.replace(".js", ""));
const FPS = 25, JOBS = Number(process.env.JOBS || 4);

const types = { ".html": "text/html", ".js": "text/javascript", ".woff2": "font/woff2" };
const server = createServer(async (q, r) => {
  try { const p = normalize(new URL(q.url, "http://x").pathname); const b = await readFile(join(root, p)); r.writeHead(200, { "content-type": types[extname(p)] || "application/octet-stream" }); r.end(b); }
  catch { r.writeHead(404); r.end(); }
});
await new Promise(ok => server.listen(0, "127.0.0.1", ok));
const url = `http://127.0.0.1:${server.address().port}/scripts/media/page.html?`;
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });

async function open(name) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 560 } });
  page.on("pageerror", e => console.error(name, e.message));
  page.on("console", m => m.type() === "error" && console.error(name, m.text()));
  await page.goto(url + name); await page.waitForFunction(() => window.ready, null, { timeout: 20000 });
  const meta = await page.evaluate(() => window.meta);
  await page.setViewportSize({ width: 1200, height: meta.h || 560 });
  return { page, meta };
}

// Work is cut into frame ranges so that every core stays busy.
const tasks = [], left = new Map(), info = new Map();
for (const name of scenes) {
  const { page, meta } = await open(name); await page.close();
  const n = still ? 4 : Math.round(meta.seconds * FPS), parts = still ? 1 : 4;
  await rm(join(tmp, name), { recursive: true, force: true }); await mkdir(join(tmp, name), { recursive: true });
  info.set(name, n); left.set(name, parts);
  for (let k = 0; k < parts; k++) tasks.push({ name, n, from: Math.floor(n * k / parts), to: Math.floor(n * (k + 1) / parts) });
}
await mkdir(outDir, { recursive: true });
await Promise.all(Array.from({ length: JOBS }, async () => {
  for (let t; (t = tasks.shift());) {
    const { page } = await open(t.name);
    for (let i = t.from; i < t.to; i++) {
      await page.evaluate(u => window.at(u), still ? (i + .5) / t.n : i / t.n);
      await page.screenshot({ path: join(tmp, t.name, String(i).padStart(4, "0") + ".png") });
    }
    await page.close();
    left.set(t.name, left.get(t.name) - 1);
    if (!left.get(t.name) && !still) {
      const out = join(outDir, t.name + ".gif");
      await run("ffmpeg", ["-y", "-v", "error", "-framerate", String(FPS), "-i", join(tmp, t.name, "%04d.png"), "-filter_complex", "split[a][b];[a]palettegen=max_colors=64:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle", "-loop", "0", out]);
      console.log(`${t.name}.gif  ${info.get(t.name)} frames  ${((await stat(out)).size / 1e6).toFixed(1)} MB`);
    }
  }
}));
await browser.close(); server.close();
