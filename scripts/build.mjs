// Turns src/ into a static site in dist/. No dependencies.
//   BASE_PATH=/spawnix     serve the site from a sub-folder
//   SITE_URL=https://...   absolute address used in sitemap.xml
//   FORM_URL=https://...   endpoint that receives the forms as JSON
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "src"), dist = join(root, "dist");
const esc = s => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export async function listPages() {
  const files = (await readdir(join(src, "pages"), { recursive: true })).filter(f => f.endsWith(".html"));
  return Promise.all(files.sort().map(async f => {
    const raw = await readFile(join(src, "pages", f), "utf8"), end = raw.indexOf("-->");
    const name = f.replaceAll("\\", "/").replace(/\.html$/, "");
    return { route: name === "index" ? "/" : "/" + name, meta: JSON.parse(raw.slice(4, end)), html: raw.slice(end + 3).trim() };
  }));
}

export async function build({ base = process.env.BASE_PATH || "", site = process.env.SITE_URL || "http://localhost:4173", form = process.env.FORM_URL || "" } = {}) {
  base = base.replace(/\/$/, "");
  site = site.replace(/\/$/, "");
  const partials = await readFile(join(src, "partials.html"), "utf8");
  const rebase = html => base ? html.replace(/(href|src|action)="\/(?!\/)/g, `$1="${base}/`) : html;
  const pages = await listPages();

  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
  await cp(join(src, "public"), dist, { recursive: true });
  await cp(join(src, "fonts"), join(dist, "fonts"), { recursive: true });
  await writeFile(join(dist, "styles.css"), (await readFile(join(src, "styles.css"), "utf8")).replaceAll("url(/", `url(${base}/`));
  await writeFile(join(dist, "app.js"), await readFile(join(src, "app.js"), "utf8") + "\n" + await readFile(join(src, "background.js"), "utf8"));

  for (const { route, meta, html } of pages) {
    let body = partials.replace("{{content}}", () => html);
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
<meta name="theme-color" content="#000">
<link rel="icon" href="/favicon.svg">
<link rel="stylesheet" href="/styles.css">
</head>
<body data-form="${esc(form)}"${meta.bare ? ' class="bare"' : ""}>
${body}
<script src="/app.js" defer></script>
</body>
</html>
`;
    const out = route === "/404" ? join(dist, "404.html") : join(dist, route, "index.html");
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, rebase(doc));
  }

  const open = pages.filter(p => p.route !== "/404");
  await writeFile(join(dist, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${open.map(p => `  <url><loc>${site}${base}${p.route}</loc></url>`).join("\n")}\n</urlset>\n`);
  await writeFile(join(dist, "llms.txt"), `# Spawnix\n\n> Isolated sandboxes for AI agents. In development: the documentation describes the interface of the private beta, and speed figures are launch targets.\n\n${open.map(p => `- [${p.meta.title}](${site}${base}${p.route})`).join("\n")}\n`);
  return { pages: pages.length, dist: relative(process.cwd(), dist) || "." };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = await build();
  console.log(`Built ${r.pages} pages into ${r.dist}`);
}
