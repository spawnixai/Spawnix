// Turns src/ into a static site in dist/. No dependencies.
//   BASE_PATH=/spawnix     serve the site from a sub-folder
//   SITE_URL=https://...   public address, instead of the one in site.config.json
//   FORM_URL=https://...   endpoint that receives the forms as JSON, instead of /api/forms
import { createHash } from "node:crypto";
import { build as bundle } from "esbuild";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "src"), dist = join(root, "dist");
const hidden = new Set(["/404", "/login", "/console", "/run"]); // not for search engines
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
const plain = h => h.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

// The description is the first paragraph of the page, unless its settings line has a "description".
function describe(meta, html) {
  if (meta.description) return meta.description;
  const p = html.match(/<p class="(?:lead|sub)"[^>]*>([\s\S]*?)<\/p>/) || html.match(/<\/h1>[\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/), t = plain(p?.[1] || "");
  if (t.length <= 170) return t;
  const cut = t.slice(0, 170), end = cut.lastIndexOf(". ");
  return end > 60 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(" ")) + "…";
}

export async function listPages() {
  const files = (await readdir(join(src, "pages"), { recursive: true })).filter(f => f.endsWith(".html"));
  return Promise.all(files.sort().map(async f => {
    const raw = await readFile(join(src, "pages", f), "utf8"), end = raw.indexOf("-->");
    const name = f.replaceAll("\\", "/").replace(/\.html$/, "");
    return { route: name === "index" ? "/" : "/" + name, meta: JSON.parse(raw.slice(4, end)), html: raw.slice(end + 3).trim() };
  }));
}

export async function build({ base = process.env.BASE_PATH || "", site = process.env.SITE_URL, form = process.env.FORM_URL } = {}) {
  base = base.replace(/\/$/, "");
  const config = JSON.parse(await readFile(join(root, "site.config.json"), "utf8"));
  site = (site ?? config.url).replace(/\/$/, "");
  form ??= base + "/api/forms";
  const at = route => site + base + route;
  const partials = await readFile(join(src, "partials.html"), "utf8");
  const rebase = html => base ? html.replace(/(href|src|action)="\/(?!\/)/g, `$1="${base}/`) : html;
  const pages = await listPages();

  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
  await cp(join(src, "public"), dist, { recursive: true });
  await cp(join(src, "fonts"), join(dist, "fonts"), { recursive: true });
  await writeFile(join(dist, "styles.css"), (await readFile(join(src, "styles.css"), "utf8")).replaceAll("url(/", `url(${base}/`));
  await writeFile(join(dist, "app.js"), await readFile(join(src, "app.js"), "utf8") + "\n" + await readFile(join(src, "background.js"), "utf8"));

  let wallet = "";
  if (config.privyAppId) {
    const { metafile } = await bundle({ entryPoints: [join(src, "wallet.js")], outdir: join(dist, "wallet"), entryNames: "[name]-[hash]", chunkNames: "[hash]", bundle: true, splitting: true, format: "esm", platform: "browser", target: "es2022", minify: true, legalComments: "none", metafile: true, logLevel: "error", define: { "process.env.NODE_ENV": '"production"' } });
    const entry = Object.keys(metafile.outputs).find(f => metafile.outputs[f].entryPoint?.endsWith("src/wallet.js"));
    wallet = ` data-privy="${esc(config.privyAppId)}" data-wallet="${base}/wallet/${entry.split("/").pop()}"`;
  }

  const hash = async f => createHash("sha256").update(await readFile(join(dist, f))).digest("hex").slice(0, 10);
  const css = await hash("styles.css"), js = await hash("app.js");

  for (const { route, meta, html } of pages) {
    const about = describe(meta, html), open = !hidden.has(route);
    let body = partials.replace("{{content}}", () => meta.planned ? html.replace('</details><h1>', '</details><p class="soon">Coming soon. This page describes a part of Spawnix that is not released yet. <a href="/docs/quickstart">See what you can use today</a>.</p><h1>') : html);
    if (meta.nav === "sol") body = body.replace('data-menu="m-sol"', 'data-menu="m-sol" data-cur');
    if (meta.nav === "res") body = body.replace('data-menu="m-res"', 'data-menu="m-res" data-cur');
    if (meta.nav) body = body.replace(`data-nav="${meta.nav}"`, `data-nav="${meta.nav}" data-cur`);
    body = body.replace(/class="([^"]*)"([^>]*) data-cur/g, 'class="$1 cur"$2');
    const doc = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(meta.title)}</title>
<meta name="description" content="${esc(about)}">
${open ? "" : '<meta name="robots" content="noindex">\n'}${site && open ? `<link rel="canonical" href="${at(route)}">\n<meta property="og:url" content="${at(route)}">\n<meta property="og:image" content="${at("/og.png")}">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta property="og:image:alt" content="Spawnix, isolated sandboxes for AI agents">\n` : ""}<meta property="og:type" content="website">
<meta property="og:site_name" content="Spawnix">
<meta property="og:title" content="${esc(meta.title)}">
<meta property="og:description" content="${esc(about)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@spawnixagent">
<meta name="theme-color" content="#000000">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preload" href="/fonts/host.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css?v=${css}">
</head>
<body data-form="${esc(form)}"${wallet}${meta.bare ? ' class="bare"' : ""}>
${body}
<script src="/app.js?v=${js}" defer></script>
</body>
</html>
`;
    const out = route === "/404" ? join(dist, "404.html") : join(dist, route, "index.html");
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, rebase(doc));
  }

  const open = pages.filter(p => !hidden.has(p.route));
  await writeFile(join(dist, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${open.map(p => `  <url><loc>${at(p.route)}</loc></url>`).join("\n")}\n</urlset>\n`);
  await writeFile(join(dist, "llms.txt"), `# Spawnix\n\n> Isolated sandboxes for AI agents. Open today: agent runs, the HTTP API, the command line program and the JavaScript and Python clients. Coming soon: snapshots and forks. Pages about them say so. No speed has been measured yet.\n\n${open.map(p => `- [${p.meta.title}](${at(p.route)})`).join("\n")}\n`);
  await writeFile(join(dist, "robots.txt"), `User-agent: *\nDisallow: /api/\nDisallow: /inbox\n${site ? `\nSitemap: ${at("/sitemap.xml")}\n` : ""}`);
  return { pages: pages.length, dist: relative(process.cwd(), dist) || "." };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await build();
  console.log(`Built ${r.pages} pages into ${r.dist}`);
}
