// Serves the forms of the website and the agent runs (runs.js). Everything else comes from dist/.
//   POST /api/forms   stores one message
//   GET  /inbox       shows the messages, protected with the secret INBOX_PASSWORD
//   GET  /inbox.csv   the same as a file
import { DurableObject } from "cloudflare:workers";
import { Runs, keyring, runs } from "./runs.js";
export { Runs };

const FIELDS = {
  access: ["email", "company", "use", "peak", "note"],
  contact: ["email", "name", "subject", "message"],
  "validity-report": ["email", "company", "repo", "runs", "current", "problem"],
};
const REQUIRED = { access: ["email"], contact: ["email", "subject", "message"], "validity-report": ["email", "repo"] };
const EMAIL = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
const MAX_BODY = 16_000, MAX_FIELD = 4_000, HOUR = 3_600_000;

const json = (status, message) => Response.json({ message }, { status, headers: { "cache-control": "no-store" } });

export class Inbox extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, form TEXT NOT NULL, email TEXT NOT NULL, data TEXT NOT NULL)");
    this.hits = new Map();
  }
  // Counts events per visitor in memory only. No address is written to storage.
  allow(key, limit) {
    const now = Date.now(), list = (this.hits.get(key) || []).filter(t => now - t < HOUR);
    if (this.hits.size > 5000) this.hits.clear();
    if (list.length >= limit) return false;
    list.push(now); this.hits.set(key, list);
    return true;
  }
  add(form, data) { this.ctx.storage.sql.exec("INSERT INTO messages (at, form, email, data) VALUES (?, ?, ?, ?)", new Date().toISOString(), form, data.email, JSON.stringify(data)); }
  list() { return this.ctx.storage.sql.exec("SELECT id, at, form, data FROM messages ORDER BY id DESC LIMIT 2000").toArray(); }
  remove(id) { this.ctx.storage.sql.exec("DELETE FROM messages WHERE id = ?", id); }
}

const inbox = env => env.INBOX.get(env.INBOX.idFromName("main"));
const visitor = req => req.headers.get("cf-connecting-ip") || "local";
const sameOrigin = (req, url) => !req.headers.get("origin") || req.headers.get("origin") === url.origin;

async function receive(req, env, url) {
  if (req.method !== "POST") return json(405, "Use POST.");
  if (!sameOrigin(req, url)) return json(403, "This form can only be sent from the website.");
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json(413, "That message is too long.");
  let body; try { body = JSON.parse(raw); } catch { return json(400, "The form could not be read."); }
  if (!body || typeof body !== "object") return json(400, "The form could not be read.");
  if (body.form === "invite" || body.form === "login") return json(409, "Sign in with a wallet on the login page. There are no codes.");
  if (!Object.hasOwn(FIELDS, body.form)) return json(400, "Unknown form.");
  if (body.website) return json(200, "Received. We will reply by email."); // filled in by a bot

  const data = {};
  for (const k of FIELDS[body.form]) if (typeof body[k] === "string" && body[k].trim()) data[k] = body[k].trim().slice(0, MAX_FIELD);
  if (!EMAIL.test(data.email || "")) return json(400, "Please enter a valid email address.");
  if (REQUIRED[body.form].some(k => !data[k])) return json(400, "Please fill in all required fields.");
  const box = inbox(env);
  if (!await box.allow("form:" + visitor(req), 8)) return json(429, "Too many messages from here. Please try again in an hour.");
  await box.add(body.form, data);
  return json(200, body.form === "access" ? "Received. We will email you when snapshots and forks open." : "Received. We will reply by email.");
}

async function equal(a, b) {
  const h = s => crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return crypto.subtle.timingSafeEqual(await h(a), await h(b));
}
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// A leading = + - @ would be run as a formula by a spreadsheet.
const cell = s => `"${String(s ?? "").replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;

async function read(req, env, url) {
  const secure = { "cache-control": "no-store", "x-robots-tag": "noindex", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'", "referrer-policy": "same-origin", "x-content-type-options": "nosniff" };
  if (!env.INBOX_PASSWORD) return new Response("Set the secret INBOX_PASSWORD on the Worker first.", { status: 503, headers: secure });
  const box = inbox(env), sent = req.headers.get("authorization") || "";
  let password = ""; try { password = sent.startsWith("Basic ") ? new TextDecoder().decode(Uint8Array.from(atob(sent.slice(6)), c => c.charCodeAt(0))).split(":").slice(1).join(":") : ""; } catch { /* not base64 */ }
  if (!password || !await equal(password, env.INBOX_PASSWORD)) {
    if (password && !await box.allow("login:" + visitor(req), 10)) return new Response("Too many attempts. Try again in an hour.", { status: 429, headers: secure });
    return new Response("Password needed.", { status: 401, headers: { ...secure, "www-authenticate": 'Basic realm="Spawnix inbox", charset="UTF-8"' } });
  }
  if (req.method === "POST") {
    if (!sameOrigin(req, url)) return new Response("Refused.", { status: 403, headers: secure });
    const id = Number((await req.formData()).get("id"));
    if (Number.isInteger(id)) await box.remove(id);
    return new Response(null, { status: 303, headers: { ...secure, location: "/inbox" } });
  }
  const rows = (await box.list()).map(r => ({ ...r, data: JSON.parse(r.data) }));
  if (url.pathname === "/inbox.csv") {
    const keys = [...new Set(Object.values(FIELDS).flat())];
    const csv = [["at_utc", "form", ...keys], ...rows.map(r => [r.at, r.form, ...keys.map(k => r.data[k])])].map(l => l.map(cell).join(",")).join("\r\n");
    return new Response("\ufeff" + csv, { headers: { ...secure, "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="spawnix-inbox.csv"' } });
  }
  const items = rows.map(r => `<li><header><b>${esc(r.data.email)}</b><span>${esc(r.form)}, ${esc(r.at.slice(0, 16).replace("T", " "))} UTC</span></header><dl>${Object.entries(r.data).filter(([k]) => k !== "email").map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl><details><summary>Delete</summary><form method="post" action="/inbox"><input type="hidden" name="id" value="${r.id}"><button>Delete this message</button></form></details></li>`).join("");
  return new Response(`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Inbox, Spawnix</title><style>body{background:#000;color:#fff;font:16px/1.5 system-ui;margin:0 auto;max-width:760px;padding:24px 16px}a,b{color:#39ff14}ul{list-style:none;padding:0}li{border:1px solid #333;padding:16px;margin:12px 0}header{display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px 16px}span,dt,summary{color:#8f8f8f;font-size:14px}dd{margin:0 0 8px;white-space:pre-wrap;overflow-wrap:anywhere}button{background:#222;color:#fff;border:1px solid #555;padding:10px 14px;margin-top:8px}</style><h1>Inbox</h1><p>${rows.length} messages. <a href="/inbox.csv">Download as CSV</a></p><ul>${items}</ul></html>`, { headers: { ...secure, "content-type": "text/html; charset=utf-8" } });
}

// One address for everybody: no www, and always https.
function home(address) {
  const url = new URL(address), local = /^(localhost|127\.0\.0\.1)$/.test(url.hostname);
  if (local || (url.protocol === "https:" && !url.hostname.startsWith("www."))) return null;
  url.protocol = "https:"; url.hostname = url.hostname.replace(/^www\./, "");
  return url.href;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), to = home(req.url);
    if (to) return new Response(null, { status: 308, headers: { location: to } });
    if (url.pathname === "/api/forms") return receive(req, env, url).catch(e => { console.error(e); return json(500, "Something went wrong on our side. Please try again."); });
    if (url.pathname === "/api/runs" || url.pathname.startsWith("/api/runs/")) return runs(req, env, url).catch(e => { console.error(e); return json(500, "Something went wrong on our side. Please try again."); });
    if (url.pathname === "/api/keys" || url.pathname.startsWith("/api/keys/")) return keyring(req, env, url).catch(e => { console.error(e); return json(500, "Something went wrong on our side. Please try again."); });
    if (url.pathname === "/inbox" || url.pathname === "/inbox.csv") return read(req, env, url);
    return env.ASSETS.fetch(req);
  },
};
