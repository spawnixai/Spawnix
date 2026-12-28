// Agent runs: a signed-in visitor gives a task, and Claude does it in a sandbox hosted by Anthropic (Managed Agents).
//   GET    /api/runs           limits, and the runs of this account
//   POST   /api/runs           starts one: {task, repo}
//   GET    /api/runs/:id       state and steps
//   POST   /api/runs/:id/stop  stops it
//   DELETE /api/runs/:id       deletes it, here and at Anthropic
//   GET    /api/keys           the API keys of this account, without their values
//   POST   /api/keys           makes one: {name}. Its value is in this answer and nowhere else
//   DELETE /api/keys/:id       revokes one
// Runs accept a Privy sign-in or an API key. Keys can only be managed with a sign-in.
// Needs the secret ANTHROPIC_API_KEY. Without it the feature is closed.
import { DurableObject } from "cloudflare:workers";
import Anthropic from "@anthropic-ai/sdk";
import config from "../site.config.json";

const AGENT = {
  name: "Spawnix runner", model: { id: "claude-opus-5-6", effort: "medium" },
  system: "You do one task for a visitor of Spawnix in a fresh Linux sandbox. Nobody can answer questions during the run, so make a sensible choice and go on. If a repository is given, clone it into /workspace/repo with git clone --depth 1 and work there. Change only what the task needs, and run the project's own tests when there are any. You have a small budget: keep commands and their output short. The network reaches only code hosts and package registries. At the end, if you changed files in a repository, run git diff as your last command. Then write a short summary in plain text, without headings: what you did, what you checked and what is not done.",
  tools: [{ type: "agent_toolset_20260401", default_config: { enabled: true, permission_policy: { type: "always_allow" } }, configs: [{ name: "web_fetch", enabled: false }, { name: "web_search", enabled: false }] }],
};
const ENVIRONMENT = { name: "spawnix-runner", config: { type: "cloud", networking: { type: "limited", allow_package_managers: true } } };
const REPO = /^https:\/\/github\.com\/[\w-]{1,39}\/[\w.-]{1,100}$/;
const KEY = /^spx_[0-9a-f]{48}$/, KEYS = 5;
const OUT = 6000, STEPS = 400, FRESH = 2500;
const day = () => new Date().toISOString().slice(0, 10);
const answer = (status, body) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const clip = (s, n = OUT) => s.length > n ? s.slice(0, n) + `\n… ${s.length - n} more characters` : s;
const text = c => (c || []).map(b => b.type === "text" ? b.text : `[${b.type}]`).join("\n");

function command(e) {
  const i = e.input || {}, path = i.file_path || i.path || i.pattern || "";
  return e.name === "bash" ? String(i.command ?? "") : `${e.name} ${path}`.trim();
}
// Turns the events of a session into the few things a visitor wants to see.
export function read(events) {
  const steps = []; let state = "starting";
  for (const e of events) {
    if (e.type === "agent.message") { const t = text(e.content).trim(); if (t) steps.push({ t: "text", s: clip(t) }); }
    else if (e.type === "agent.tool_use") steps.push({ t: "cmd", s: clip(command(e), 2000) });
    else if (e.type === "agent.tool_result") { const s = text(e.content).trim(); if (s) steps.push({ t: e.is_error ? "err" : "out", s: clip(s) }); }
    else if (e.type === "session.status_running" || e.type === "session.status_rescheduled") state = "running";
    else if (e.type === "session.status_terminated") { if (state !== "done") state = "failed"; }
    else if (e.type === "session.status_idle") state = { end_turn: "done", budget_reached: "limit", refusal: "refused", requires_action: "running" }[e.stop_reason?.type] || "failed";
  }
  return { state, steps: steps.slice(-STEPS) };
}

export class Runs extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.sql = ctx.storage.sql; this.polls = new Map();
    this.sql.exec("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS runs (id TEXT PRIMARY KEY, who TEXT NOT NULL, day TEXT NOT NULL, at TEXT NOT NULL, task TEXT NOT NULL, repo TEXT NOT NULL, session TEXT, state TEXT NOT NULL, cost INTEGER, steps TEXT, stopped INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS keys (id TEXT PRIMARY KEY, who TEXT NOT NULL, hash TEXT NOT NULL UNIQUE, name TEXT NOT NULL, tail TEXT NOT NULL, at TEXT NOT NULL, used TEXT)");
  }
  get claude() { return this.client ??= new Anthropic({ apiKey: this.env.ANTHROPIC_API_KEY, baseURL: this.env.CLAUDE_URL || undefined, timeout: 25_000 }); }
  // The agent and its environment are created once and used for every run. A changed definition gets a new one.
  setup() {
    return this.ready ??= (async () => {
      const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([AGENT, ENVIRONMENT])));
      const v = [...new Uint8Array(h)].slice(0, 6).map(b => b.toString(16).padStart(2, "0")).join("");
      const keep = async (k, make) => {
        const row = this.sql.exec("SELECT v FROM meta WHERE k = ?", k + v).toArray()[0]; if (row) return row.v;
        const { id } = await make(); this.sql.exec("INSERT INTO meta (k, v) VALUES (?, ?)", k + v, id); return id;
      };
      return {
        environment: await keep("environment:", () => this.claude.beta.environments.create({ ...ENVIRONMENT, name: `${ENVIRONMENT.name}-${v}` })),
        agent: await keep("agent:", () => this.claude.beta.agents.create(AGENT)),
      };
    })().catch(e => { this.ready = null; throw e; });
  }
  keys(who) { return { max: KEYS, keys: this.sql.exec("SELECT id, name, tail, at, used FROM keys WHERE who = ? ORDER BY at DESC", who).toArray() }; }
  addKey(who, name, hash, tail) {
    if (this.sql.exec("SELECT COUNT(*) AS n FROM keys WHERE who = ?", who).one().n >= KEYS) return null;
    const row = { id: "key_" + crypto.randomUUID().replaceAll("-", "").slice(0, 12), name, tail, at: new Date().toISOString(), used: null };
    this.sql.exec("INSERT INTO keys (id, who, hash, name, tail, at) VALUES (?, ?, ?, ?, ?, ?)", row.id, who, hash, name, tail, row.at);
    return row;
  }
  dropKey(who, id) { return this.sql.exec("DELETE FROM keys WHERE id = ? AND who = ? RETURNING id", id, who).toArray().length > 0; }
  owner(hash) {
    const k = this.sql.exec("SELECT id, who, used FROM keys WHERE hash = ?", hash).toArray()[0]; if (!k) return null;
    const now = new Date().toISOString().slice(0, 16); if (k.used !== now) this.sql.exec("UPDATE keys SET used = ? WHERE id = ?", now, k.id);
    return k.who;
  }
  limits(who) {
    const n = (q, ...a) => this.sql.exec(`SELECT COUNT(*) AS n FROM runs WHERE day = ? AND state != 'void' ${q}`, day(), ...a).one().n;
    const { RUNS_PER_ACCOUNT: mine, RUNS_PER_DAY: all, RUN_CAP_CENTS: cap } = this.env;
    return { open: !!this.env.ANTHROPIC_API_KEY, left: Math.max(0, Math.min(mine - n("AND who = ?", who), all - n(""))), perDay: mine, full: n("") >= all, capCents: cap };
  }
  row(who, id) { return this.sql.exec("SELECT * FROM runs WHERE id = ? AND who = ? AND hidden = 0", id, who).toArray()[0]; }
  view(r, steps) { return { id: r.id, at: r.at, task: r.task, repo: r.repo, state: r.state, cost: r.cost, ...(steps ? { steps } : {}) }; }
  list(who) { return { ...this.limits(who), runs: this.sql.exec("SELECT * FROM runs WHERE who = ? AND hidden = 0 AND state != 'void' ORDER BY at DESC LIMIT 30", who).toArray().map(r => this.view(r)) }; }

  async start(who, task, repo) {
    // A run that got no session within five minutes was cut off while starting. Nothing was spent on it.
    this.sql.exec("UPDATE runs SET state = 'void' WHERE state = 'starting' AND session IS NULL AND at < ?", new Date(Date.now() - 300_000).toISOString());
    const l = this.limits(who);
    if (!l.open) return [503, { message: "Runs are not open yet." }];
    if (!l.left) return [429, { message: l.full ? "All runs of today are taken. New ones open at 00:00 UTC." : "You have used your runs for today. New ones open at 00:00 UTC." }];
    if (this.sql.exec("SELECT id FROM runs WHERE who = ? AND state IN ('starting','running')", who).toArray().length) return [409, { message: "One of your runs is still going. Wait for it, or stop it first." }];
    const id = "run_" + crypto.randomUUID().replaceAll("-", "").slice(0, 16);
    // Written down before the first request, so that two clicks cannot take the same place.
    this.sql.exec("INSERT INTO runs (id, who, day, at, task, repo, state) VALUES (?, ?, ?, ?, ?, ?, 'starting')", id, who, day(), new Date().toISOString(), task, repo);
    let session;
    try {
      const { agent, environment } = await this.setup();
      session = await this.claude.beta.sessions.create({ agent, environment_id: environment, title: id, budget: { type: "limit", max_list_cost: { amount: String(l.capCents), currency: "USD" } } });
      this.sql.exec("UPDATE runs SET session = ? WHERE id = ?", session.id, id);
      await this.claude.beta.sessions.events.send(session.id, { events: [{ type: "user.message", content: [{ type: "text", text: (repo ? `Repository: ${repo}\n\n` : "") + `Task:\n${task}` }] }] });
    } catch (e) {
      console.error("run did not start", e?.status, e?.message);
      // Without a session nothing was spent and the place is free again. With one, the place stays taken.
      this.sql.exec("UPDATE runs SET state = ? WHERE id = ?", session ? "failed" : "void", id);
      return [502, { message: "The run could not be started. Please try again later." }];
    }
    return [201, this.view(this.row(who, id), [])];
  }
  async show(who, id) {
    const r = this.row(who, id); if (!r) return [404, { message: "No such run." }];
    if (r.steps || !r.session) return [200, this.view(r, JSON.parse(r.steps || "[]"))];
    let p = this.polls.get(id);
    if (!p || Date.now() - p.at > FRESH) { p = { at: Date.now(), work: this.refresh(r) }; this.polls.set(id, p); }
    try { const steps = await p.work; return [200, this.view(this.row(who, id) || r, steps)]; }
    catch (e) { this.polls.delete(id); console.error("run could not be read", e?.status, e?.message); return [502, { message: "The run could not be read right now." }]; }
  }
  async refresh(r) {
    const events = []; for await (const e of this.claude.beta.sessions.events.list(r.session)) { events.push(e); if (events.length >= 3000) break; }
    let { state, steps } = read(events);
    if (r.state === "failed" && state === "starting") state = "failed";
    const over = !["starting", "running"].includes(state);
    if (over && (r.stopped || this.row(r.who, r.id)?.stopped)) state = "stopped";
    const s = await this.claude.beta.sessions.retrieve(r.session), c = s.usage?.list_cost;
    this.sql.exec("UPDATE runs SET state = ?, cost = ? WHERE id = ?", state, c ? Math.round(Number(c.amount)) : null, r.id);
    if (over) {
      let kept = JSON.stringify(steps); while (kept.length > 1_500_000) { steps = steps.slice(Math.ceil(steps.length / 4)); kept = JSON.stringify(steps); }
      this.sql.exec("UPDATE runs SET steps = ? WHERE id = ?", kept, r.id); this.polls.delete(r.id);
    }
    return steps;
  }
  async stop(who, id) {
    const r = this.row(who, id); if (!r) return [404, { message: "No such run." }];
    if (r.session && !r.steps) {
      this.sql.exec("UPDATE runs SET stopped = 1 WHERE id = ?", id);
      try { await this.claude.beta.sessions.events.send(r.session, { events: [{ type: "user.interrupt" }] }); }
      catch (e) { this.sql.exec("UPDATE runs SET stopped = 0 WHERE id = ?", id); console.error("run could not be stopped", e?.status, e?.message); return [502, { message: "The run could not be stopped. Please try again." }]; }
    }
    return [200, { message: "Stopping." }];
  }
  async remove(who, id) {
    const r = this.row(who, id); if (!r) return [404, { message: "No such run." }];
    if (["starting", "running"].includes(r.state)) return [409, { message: "Stop the run first." }];
    if (r.session) try { await this.claude.beta.sessions.delete(r.session); } catch (e) { if (e?.status !== 404) { console.error("run could not be deleted", e?.status, e?.message); return [502, { message: "The run could not be deleted. Please try again." }]; } }
    // The empty row stays until its day is over, because it still counts for the daily limit.
    this.sql.exec("UPDATE runs SET hidden = 1, task = '', repo = '', steps = NULL WHERE id = ?", id);
    this.sql.exec("DELETE FROM runs WHERE hidden = 1 AND day != ?", day());
    return [200, { message: "Deleted." }];
  }
}

/* who is asking: the Privy access token, checked against Privy's public keys */
const ISSUER = "privy.io"; let keys, keysAt = 0;
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const part = s => JSON.parse(new TextDecoder().decode(bytes(s)));
async function publicKey(kid, env) {
  if (!keys?.[kid] && Date.now() - keysAt > 30_000) {
    keysAt = Date.now();
    const r = await fetch(env.PRIVY_KEYS || `https://auth.privy.io/api/v1/apps/${config.privyAppId}/jwks.json`); if (!r.ok) throw Error("keys " + r.status);
    keys = Object.fromEntries((await r.json()).keys.map(k => [k.kid, k]));
  }
  return keys?.[kid];
}
export async function account(req, env) {
  const [h, p, s, more] = (req.headers.get("authorization") || "").replace(/^Bearer /, "").split(".");
  if (!h || !p || !s || more !== undefined) return null;
  let head, body, sig; try { head = part(h); body = part(p); sig = bytes(s); } catch { return null; }
  if (head.alg !== "ES256") return null;
  const jwk = await publicKey(head.kid, env); if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y }, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  if (!await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, sig, new TextEncoder().encode(`${h}.${p}`))) return null;
  const now = Date.now() / 1000;
  return body.iss === ISSUER && body.aud === config.privyAppId && body.exp > now && typeof body.sub === "string" && body.sub ? body.sub : null;
}

const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const digest = async s => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
const main = env => env.RUNS.get(env.RUNS.idFromName("main"));

export async function keyring(req, env, url) {
  const [, , , id, more] = url.pathname.split("/"), m = req.method;
  if (req.headers.get("origin") && req.headers.get("origin") !== url.origin) return answer(403, { message: "This can only be used from the website." });
  const who = await account(req, env); if (!who) return answer(401, { message: "Please connect your wallet and sign in." });
  if (!id && m === "GET") return answer(200, await main(env).keys(who));
  if (!id && m === "POST") {
    let b; try { b = JSON.parse((await req.text()).slice(0, 2000)); } catch { b = null; }
    const name = typeof b?.name === "string" ? b.name.trim().slice(0, 40) : ""; if (!name) return answer(400, { message: "Please give the key a name." });
    const key = "spx_" + hex(crypto.getRandomValues(new Uint8Array(24))), row = await main(env).addKey(who, name, await digest(key), key.slice(-4));
    return row ? answer(201, { ...row, key }) : answer(409, { message: `You already have ${KEYS} keys. Revoke one first.` });
  }
  if (id && !more && m === "DELETE") return await main(env).dropKey(who, id) ? answer(200, { message: "Revoked." }) : answer(404, { message: "No such key." });
  return answer(404, { message: "Nothing at this address." });
}

export async function runs(req, env, url) {
  const [, , , id, action, more] = url.pathname.split("/");
  if (req.headers.get("origin") && req.headers.get("origin") !== url.origin) return answer(403, { message: "This can only be used from the website." });
  if (url.pathname === "/api/runs/open") return answer(200, { open: !!env.ANTHROPIC_API_KEY });
  const store = main(env), m = req.method, sent = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  const who = KEY.test(sent) ? await store.owner(await digest(sent)) : await account(req, env);
  if (!who) return answer(401, { message: sent.startsWith("spx_") ? "This API key is not valid. Make a new one in the console." : "Please connect your wallet and sign in." });
  if (!id && m === "GET") return answer(200, await store.list(who));
  if (!id && m === "POST") {
    const raw = await req.text(); if (raw.length > 12_000) return answer(413, { message: "That task is too long." });
    let b; try { b = JSON.parse(raw); } catch { b = null; }
    const task = typeof b?.task === "string" ? b.task.trim() : "", repo = typeof b?.repo === "string" ? b.repo.trim().replace(/\/$/, "").replace(/\.git$/, "") : "";
    if (task.length < 8) return answer(400, { message: "Please describe the task in a sentence or two." });
    if (task.length > 4000) return answer(400, { message: "Please keep the task under 4,000 characters." });
    if (repo && !REPO.test(repo)) return answer(400, { message: "Please give a public GitHub address, like https://github.com/you/repo" });
    return answer(...await store.start(who, task, repo));
  }
  if (id && !more && !action && m === "GET") return answer(...await store.show(who, id));
  if (id && !more && !action && m === "DELETE") return answer(...await store.remove(who, id));
  if (id && !more && action === "stop" && m === "POST") return answer(...await store.stop(who, id));
  return answer(404, { message: "Nothing at this address." });
}
