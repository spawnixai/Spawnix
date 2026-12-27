// Takes the website pictures of the README: four pages, and a tour of the home page as a GIF.
// Page time is stepped by hand, so the tour is smooth however long a frame takes.
import { spawn, execFile } from "node:child_process";
import { mkdir, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const { chromium } = createRequire(import.meta.url)("playwright"), root = join(dirname(fileURLToPath(import.meta.url)), "../.."), out = join(root, "docs/media"), tmp = join(root, ".media-frames/site");
const PORT = 4199, FPS = 20, url = `http://localhost:${PORT}`;
const server = spawn("node", [join(root, "scripts/serve.mjs")], { env: { ...process.env, PORT }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise(ok => server.stdout.once("data", ok));
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const watch = (p, n) => p.on("pageerror", e => console.error(n, e.message));

async function shots() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 }); watch(page, "page");
  for (const [name, path] of [["pricing", "/pricing"], ["docs", "/docs/quickstart"], ["product", "/product"], ["console", "/console"]]) {
    await page.goto(url + path); await page.waitForTimeout(2500);
    await page.screenshot({ path: join(out, `site-${name}.png`) });
  }
}

async function tour() {
  await rm(tmp, { recursive: true, force: true }); await mkdir(tmp, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1200, height: 700 } }); watch(page, "tour");
  await page.clock.install({ time: 0 }); await page.goto(url);
  const stops = await page.evaluate(() => { const y = s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top + scrollY + r.height / 2 - 350; }; return [0, y(".pat"), y(".sec"), y(".pc:not([hidden])"), document.documentElement.scrollHeight - 700]; });
  const hold = [3.6, 1.8, 2.2, 1.6, 1.6], move = 1.1, keys = []; let t = 0;
  stops.forEach((y, i) => { keys.push([t, y], [t += hold[i], y]); t += move; });
  const total = Math.round((t - move) * FPS), ease = x => x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
  for (let i = -30; i < total; i++) {
    const s = Math.max(0, i / FPS), k = Math.max(1, keys.findIndex(q => q[0] >= s)), [a, ya] = keys[k - 1], [b, yb] = keys[k];
    await page.evaluate(y => scrollTo({ top: y, behavior: "instant" }), ya + (yb - ya) * ease((s - a) / (b - a)));
    await page.clock.runFor(1000 / FPS);
    await page.evaluate(ms => { for (const n of document.getAnimations()) { n.pause(); n.currentTime = (n.currentTime || 0) + ms; } }, 1000 / FPS);
    if (i >= 0) await page.screenshot({ path: join(tmp, String(i).padStart(4, "0") + ".png") });
  }
  const f = join(out, "site-home.gif");
  await promisify(execFile)("ffmpeg", ["-y", "-v", "error", "-framerate", String(FPS), "-i", join(tmp, "%04d.png"), "-filter_complex", "fps=20,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=48:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle", "-loop", "0", f]);
  console.log(`site-home.gif  ${total} frames  ${((await stat(f)).size / 1e6).toFixed(1)} MB`);
}
await Promise.all([shots(), tour()]);
await browser.close(); server.kill();
