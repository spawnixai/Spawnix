// Starts the real Worker with wrangler on this machine and talks to it. Run "npm run build" first.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const PORT = 8799, B = `http://127.0.0.1:${PORT}`, PASS = "local-test-password";
let child, dir;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), "spawnix-"));
  child = spawn("npx", ["wrangler", "dev", "--port", PORT, "--inspector-port", PORT + 100, "--persist-to", dir, "--var", `INBOX_PASSWORD:${PASS}`], { detached: true, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
  let log = ""; child.stdout.on("data", d => log += d); child.stderr.on("data", d => log += d);
  for (let i = 0; i < 80; i++) { try { if ((await fetch(B + "/")).ok) return; } catch { /* not up yet */ } await new Promise(r => setTimeout(r, 500)); }
  throw Error("wrangler did not start\n" + log);
});
after(async () => { try { process.kill(-child.pid); } catch { /* gone */ } await rm(dir, { recursive: true, force: true }); });
const send = (body, headers = {}) => fetch(B + "/api/forms", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
const auth = p => ({ authorization: "Basic " + Buffer.from("x:" + p).toString("base64") });

test("pages, old addresses and headers", async () => {
  const home = await fetch(B + "/");
  assert.match(home.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal((await fetch(B + "/docs/quickstart")).status, 200);
  assert.equal((await fetch(B + "/docs/quickstart/", { redirect: "manual" })).status, 307);
  const lost = await fetch(B + "/no-such-page"); assert.equal(lost.status, 404); assert.match(await lost.text(), /Nothing at this address/);
  for (const f of ["/robots.txt", "/og.png", "/favicon.ico", "/apple-touch-icon.png"]) assert.equal((await fetch(B + f)).status, 200, f);
  assert.match((await fetch(B + "/fonts/host.woff2")).headers.get("cache-control"), /immutable/);
});
test("refuses bad input", async () => {
  assert.equal((await fetch(B + "/api/forms")).status, 405);
  assert.equal((await send("{")).status, 400);
  assert.equal((await send("null")).status, 400);
  assert.equal((await send({ form: "constructor" })).status, 400);
  assert.equal((await send({ form: "access", email: "nope" })).status, 400);
  assert.equal((await send({ form: "contact", email: "a@example.com" })).status, 400);
  assert.equal((await send("x".repeat(20000))).status, 413);
  assert.equal((await send({ form: "access", email: "a@example.com" }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await send({ form: "invite", code: "x" })).status, 409);
});
test("stores a message and shows it only with the password", async () => {
  assert.equal((await send({ form: "access", email: "bot@example.com", website: "spam" })).status, 200);
  assert.equal((await send({ form: "access", email: "one@example.com", company: "=1+1", note: "<script>x</script>", other: "dropped" })).status, 200);
  assert.equal((await fetch(B + "/inbox")).status, 401);
  assert.equal((await fetch(B + "/inbox", { headers: auth("wrong") })).status, 401);
  const page = await (await fetch(B + "/inbox", { headers: auth(PASS) })).text();
  assert.match(page, /one@example\.com/); assert.doesNotMatch(page, /<script>|dropped|bot@example/);
  const csv = await (await fetch(B + "/inbox.csv", { headers: auth(PASS) })).text();
  assert.match(csv, /"'=1\+1"/);
  const id = page.match(/name="id" value="(\d+)"/)[1];
  const del = h => fetch(B + "/inbox", { method: "POST", redirect: "manual", headers: { ...auth(PASS), ...h }, body: new URLSearchParams({ id }) });
  assert.equal((await del({ origin: "https://evil.example" })).status, 403);
  assert.equal((await del({})).status, 303);
  assert.match(await (await fetch(B + "/inbox", { headers: auth(PASS) })).text(), />0 messages/);
});
test("limits how much one visitor can send and guess", async () => {
  const out = []; for (let i = 0; i < 9; i++) out.push((await send({ form: "access", email: `n${i}@example.com` })).status);
  assert.equal(out.at(-1), 429);
  const tries = []; for (let i = 0; i < 11; i++) tries.push((await fetch(B + "/inbox", { headers: auth("bad" + i) })).status);
  assert.equal(tries.at(-1), 429);
  assert.equal((await fetch(B + "/inbox", { headers: auth(PASS) })).status, 200);
});
