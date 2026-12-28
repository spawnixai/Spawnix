// Tests the agent runs with the real Worker, a stand-in for the Claude API and our own signing key in place of Privy's.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const PORT = 8797, B = `http://127.0.0.1:${PORT}`, FAKE = 8796, F = `http://127.0.0.1:${FAKE}`;
const { privyAppId } = JSON.parse(await readFile(new URL("../site.config.json", import.meta.url)));
const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]), other = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const b64 = x => Buffer.from(x).toString("base64url");
async function token(sub, change = {}, key = pair.privateKey, head = {}) {
  const now = Math.floor(Date.now() / 1000), t = b64(JSON.stringify({ alg: "ES256", typ: "JWT", kid: "k1", ...head })) + "." + b64(JSON.stringify({ iss: "privy.io", aud: privyAppId, sub, iat: now, exp: now + 3600, ...change }));
  return t + "." + b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, Buffer.from(t)));
}
const log = [], sessions = new Map(); let down = false, n = 0;
const fake = createServer(async (req, res) => {
  let raw = ""; for await (const c of req) raw += c;
  const body = raw ? JSON.parse(raw) : null, path = req.url.split("?")[0], out = (s, b) => { res.writeHead(s, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
  if (path === "/jwks") return out(200, { keys: [{ ...await crypto.subtle.exportKey("jwk", pair.publicKey), kid: "k1" }] });
  log.push({ method: req.method, path, body, key: req.headers.authorization, beta: req.headers["anthropic-beta"] });
  if (down) return out(400, { type: "error", error: { type: "invalid_request_error", message: "no credit" } });
  if (path === "/v1/environments") return out(200, { id: "env_1" });
  if (path === "/v1/agents") return out(200, { id: "agent_1", version: 1 });
  if (path === "/v1/sessions") { const id = "sesn_" + ++n; sessions.set(id, { events: [{ id: "a", type: "session.status_running" }], cost: "3" }); return out(200, { id }); }
  const [, id, ev] = path.match(/^\/v1\/sessions\/([^/]+)(\/events)?$/) || [], s = sessions.get(id);
  if (!s) return out(404, { type: "error", error: { type: "not_found_error", message: "gone" } });
  if (ev && req.method === "POST") { if (body.events[0].type === "user.interrupt") s.events.push({ type: "session.status_idle", stop_reason: { type: "end_turn" } }); return out(200, { data: [] }); }
  if (ev) return out(200, { data: s.events, next_page: null });
  if (req.method === "DELETE") { sessions.delete(id); return out(200, { id }); }
  out(200, { id, usage: { list_cost: { amount: s.cost, currency: "USD" } } });
});
let child, dir;
before(async () => {
  await new Promise(r => fake.listen(FAKE, "127.0.0.1", r));
  dir = await mkdtemp(join(tmpdir(), "spawnix-runs-"));
  child = spawn("npx", ["wrangler", "dev", "--port", PORT, "--inspector-port", PORT + 100, "--persist-to", dir, "--var", "ANTHROPIC_API_KEY:test-key", "--var", `CLAUDE_URL:${F}`, "--var", `PRIVY_KEYS:${F}/jwks`], { detached: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
  let out = ""; child.stdout.on("data", d => out += d); child.stderr.on("data", d => out += d);
  for (let i = 0; i < 80; i++) { try { if ((await fetch(B + "/")).ok) return; } catch { /* not up yet */ } await new Promise(r => setTimeout(r, 500)); }
  throw Error("wrangler did not start\n" + out);
});
after(async () => { try { process.kill(-child.pid); } catch { /* gone */ } fake.close(); fake.closeAllConnections(); await rm(dir, { recursive: true, force: true }); });
const call = async (t, path = "", method = "GET", body, headers = {}) => { const r = await fetch(B + "/api/runs" + path, { method, headers: { ...(t ? { authorization: "Bearer " + t } : {}), ...headers }, body: body && JSON.stringify(body) }); return { status: r.status, ...await r.json() }; };
const wait = ms => new Promise(r => setTimeout(r, ms)), task = "Fix the failing date tests", repo = "https://github.com/acme/app";

test("only a valid sign-in gets in", async () => {
  assert.equal((await call(null)).status, 401);
  assert.equal((await call("a.b.c")).status, 401);
  assert.equal((await call(await token("x", { exp: 1 }))).status, 401);
  assert.equal((await call(await token("x", { aud: "another-app" }))).status, 401);
  assert.equal((await call(await token("x", { iss: "evil" }))).status, 401);
  assert.equal((await call(await token("x", {}, other.privateKey))).status, 401);
  assert.equal((await call(await token("x", {}, pair.privateKey, { alg: "none" }))).status, 401);
  assert.equal((await call(await token("x"), "", "GET", undefined, { origin: "https://evil.example" })).status, 403);
  assert.equal((await call(await token("x"))).status, 200);
  assert.equal((await call(null, "/open")).open, true);
});
test("refuses bad tasks before anything is spent", async () => {
  const t = await token("x");
  assert.equal((await call(t, "", "POST", { task: "short" })).status, 400);
  assert.equal((await call(t, "", "POST", { task: "x".repeat(5000) })).status, 400);
  for (const r of ["http://github.com/a/b", "https://evil.example/a/b", "https://github.com/a/b --upload-pack=x", "https://github.com/a"]) assert.equal((await call(t, "", "POST", { task, repo: r })).status, 400, r);
  assert.equal(log.length, 0);
});
const keys = async (t, path = "", method = "GET", body, headers = {}) => { const r = await fetch(B + "/api/keys" + path, { method, headers: { ...(t ? { authorization: "Bearer " + t } : {}), ...headers }, body: body && JSON.stringify(body) }); return { status: r.status, ...await r.json() }; };
const program = (file, args, key, input) => new Promise(done => { const p = execFile(file, args, { env: { ...process.env, SPAWNIX_URL: B, SPAWNIX_API_KEY: key ?? "", XDG_CONFIG_HOME: dir, no_proxy: "127.0.0.1" } }, (e, out, err) => done({ code: e ? e.code : 0, out, err })); p.stdin.end(input || ""); });
const CLI = new URL("../src/public/spawnix.mjs", import.meta.url).pathname, PY = new URL("../src/public/", import.meta.url).pathname;

test("API keys: made once, usable for runs only, and gone when revoked", async () => {
  const a = await token("keyed"), b = await token("stranger");
  assert.equal((await keys(null)).status, 401);
  assert.equal((await keys(a, "", "POST", { name: " " })).status, 400);
  assert.equal((await keys(a, "", "GET", undefined, { origin: "https://evil.example" })).status, 403);
  const k = await keys(a, "", "POST", { name: "laptop" });
  assert.equal(k.status, 201); assert.match(k.key, /^spx_[0-9a-f]{48}$/);
  const l = await keys(a); assert.equal(l.keys.length, 1); assert.equal(l.keys[0].tail, k.key.slice(-4)); assert.equal(JSON.stringify(l).includes(k.key), false); assert.equal("hash" in l.keys[0], false);
  assert.equal((await keys(b)).keys.length, 0);
  assert.equal((await call(k.key)).left, 2);
  assert.ok((await keys(a)).keys[0].used);
  assert.equal((await call("spx_" + "0".repeat(48))).status, 401);
  assert.equal((await keys(k.key)).status, 401, "a key cannot manage keys");
  assert.equal((await keys(b, "/" + k.id, "DELETE")).status, 404);
  assert.equal((await keys(a, "/" + k.id, "DELETE")).status, 200);
  assert.equal((await call(k.key)).status, 401);
  for (let i = 0; i < 5; i++) assert.equal((await keys(a, "", "POST", { name: "k" + i })).status, 201);
  assert.equal((await keys(a, "", "POST", { name: "one too many" })).status, 409);
});
test("runs a task from start to end, and only its owner sees it", async () => {
  const a = await token("alice"), b = await token("bob"), r = await call(a, "", "POST", { task, repo: repo + ".git" });
  assert.equal(r.status, 201);
  const made = log.find(l => l.path === "/v1/sessions");
  assert.deepEqual(made.body.budget, { type: "limit", max_list_cost: { amount: "50", currency: "USD" } });
  assert.equal(made.key, "Bearer test-key"); assert.match(made.beta, /managed-agents-2026-04-01/);
  assert.deepEqual(log.find(l => l.path === "/v1/environments").body.config.networking, { type: "limited", allow_package_managers: true });
  assert.match(log.at(-1).body.events[0].content[0].text, /^Repository: https:\/\/github\.com\/acme\/app\n/);
  assert.equal((await call(a, "", "POST", { task })).status, 409);
  assert.equal((await call(b, "/" + r.id)).status, 404);
  assert.equal((await call(b, "/" + r.id + "/stop", "POST")).status, 404);
  assert.equal((await call(b, "/" + r.id, "DELETE")).status, 404);
  assert.equal((await call(a, "/" + r.id)).state, "running");
  assert.equal((await call(a, "/" + r.id, "DELETE")).status, 409);
  const s = sessions.get("sesn_1"); s.cost = "21";
  s.events.push({ type: "agent.tool_use", name: "bash", input: { command: "npm test" } }, { type: "agent.tool_result", is_error: true, content: [{ type: "text", text: "1 failed" }] }, { type: "agent.message", content: [{ type: "text", text: "Fixed." }] }, { type: "session.status_idle", stop_reason: { type: "end_turn" } });
  await wait(2700);
  const d = await call(a, "/" + r.id);
  assert.equal(d.state, "done"); assert.equal(d.cost, 21);
  assert.deepEqual(d.steps, [{ t: "cmd", s: "npm test" }, { t: "err", s: "1 failed" }, { t: "text", s: "Fixed." }]);
  const before = log.length; assert.equal((await call(a, "/" + r.id)).steps.length, 3); assert.equal(log.length, before, "a finished run is read from storage");
  assert.equal((await call(a, "/" + r.id, "DELETE")).status, 200); assert.equal(sessions.has("sesn_1"), false);
  assert.equal((await call(a, "/" + r.id)).status, 404);
  const l = await call(a); assert.equal(l.runs.length, 0); assert.equal(l.left, 1, "a deleted run still counts for the day");
});
test("a run that cannot start gives its place back", async () => {
  const t = await token("carol"); down = true;
  assert.equal((await call(t, "", "POST", { task })).status, 502); down = false;
  assert.equal((await call(t)).left, 2);
});
test("stop, the limit of an account and the limit of a day", async () => {
  const t = await token("alice"), r = await call(t, "", "POST", { task });
  assert.equal((await call(t, "/" + r.id + "/stop", "POST")).status, 200);
  assert.equal((await call(t, "/" + r.id)).state, "stopped");
  assert.equal((await call(t, "", "POST", { task })).status, 429);
  const both = await Promise.all([1, 2].map(async () => (await call(await token("dave"), "", "POST", { task })).status));
  assert.deepEqual(both.sort(), [201, 409]);
  for (const who of ["e", "f", "g"]) assert.equal((await call(await token(who), "", "POST", { task })).status, 201);
  const last = await call(await token("h"), "", "POST", { task });
  assert.equal(last.status, 429); assert.match(last.message, /All runs of today/);
  assert.equal(log.filter(l => l.path === "/v1/agents" && l.method === "POST").length <= 2, true, "the agent is made once");
});
test("the command line and the Python client", async () => {
  // The tests above used up the runs of the day, so this one reads, fails to start and deletes.
  const t = await token("alice"), { key } = await keys(t, "", "POST", { name: "cli" });
  assert.equal((await program("node", [CLI, "ls"])).code, 3);
  assert.equal((await program("node", [CLI, "ls", "--nope"], key)).code, 2);
  assert.equal((await program("node", [CLI, "login"], "", "spx_wrong")).code, 3);
  const login = await program("node", [CLI, "login"], "", key + "\n"); assert.equal(login.code, 0, login.err); assert.match(login.out, /0 of 2 runs left/);
  const ls = await program("node", [CLI, "ls", "--json"]); assert.equal(ls.code, 0, ls.err);
  const [run] = JSON.parse(ls.out); assert.equal(run.state, "stopped");
  assert.match((await program("node", [CLI, "show", run.id])).out, /stopped/);
  const full = await program("node", [CLI, "run", task]); assert.equal(full.code, 4); assert.match(full.err, /runs/i);
  const py = await program("python3", ["-c", `import sys; sys.dont_write_bytecode = True; sys.path.insert(0, ${JSON.stringify(PY)})
from spawnix import Spawnix, SpawnixError
c = Spawnix(); r = c.list()["runs"][0]; print(c.wait(r["id"])["state"])
try: c.start("${task}")
except SpawnixError as e: print(e.status)
print(c.delete(r["id"])["message"])`], key);
  assert.equal(py.code, 0, py.err); assert.equal(py.out, "stopped\n429\nDeleted.\n");
  assert.equal((await program("node", [CLI, "logout"])).code, 0); assert.equal((await program("node", [CLI, "ls"])).code, 3);
});
