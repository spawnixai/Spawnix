// Checks the built site: every internal link and asset must exist, and every #anchor must be on its page.
import { readFile, readdir, stat } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dist = join(dirname(fileURLToPath(import.meta.url)), "..", "dist"), base = (process.env.BASE_PATH || "").replace(/\/$/, "");
const files = (await readdir(dist, { recursive: true })).filter(f => f.endsWith(".html"));
const html = new Map(await Promise.all(files.map(async f => [join(dist, f), await readFile(join(dist, f), "utf8")])));
const problems = new Set();
let links = 0;

for (const [file, text] of html) {
  if (!/<title>[^<]+<\/title>/.test(text)) problems.add(`${file}: no title`);
  if (!/<meta name="description" content="[^"]{25,}/.test(text)) problems.add(`${file}: no description`);
  for (const [, url] of text.matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (/^(https?:|mailto:|data:)/.test(url)) continue;
    links++;
    const [path, hash] = url.replace(/\?[^#]*/, "").split("#");
    if (path && !path.startsWith(base + "/")) { problems.add(`${url}: outside the base path`); continue; }
    const p = path.slice(base.length), target = !path ? file : join(dist, extname(p) ? p : join(p, "index.html"));
    if (!await stat(target).catch(() => null)) problems.add(`${url}: missing`);
    else if (hash && html.has(target) && !html.get(target).includes(`id="${hash}"`)) problems.add(`${url}: no such anchor`);
  }
}
console.log(`${html.size} pages, ${links} internal links checked`);
if (problems.size) { console.error([...problems].join("\n")); process.exit(1); }
console.log("No problems found");
