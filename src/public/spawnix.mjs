#!/usr/bin/env node
// Spawnix command line program and JavaScript client, in one file without dependencies. Node.js 20 or newer.
//   node spawnix.mjs run "Write a script that prints the first ten primes and run it"
//   import { Spawnix } from "./spawnix.mjs"
import { chmod, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { pathToFileURL } from "node:url";

export const VERSION = "1.0.0";
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const isOver = run => run.state !== "starting" && run.state !== "running";

export class SpawnixError extends Error {
  constructor(message, status = 0) { super(message); this.name = "SpawnixError"; this.status = status; }
}

export class Spawnix {
  #key; #url;
  constructor({ apiKey = process.env.SPAWNIX_API_KEY, url = process.env.SPAWNIX_URL || "https://spawnix.io" } = {}) {
    if (!apiKey) throw new SpawnixError("No API key. Make one at https://spawnix.io/console and set SPAWNIX_API_KEY.", 401);
    this.#key = apiKey; this.#url = url.replace(/\/$/, "");
  }
  async #call(path, method = "GET", body) {
    let res;
    try { res = await fetch(this.#url + "/api/runs" + path, { method, headers: { authorization: "Bearer " + this.#key, "user-agent": "spawnix-js/" + VERSION, ...(body ? { "content-type": "application/json" } : {}) }, body: body && JSON.stringify(body) }); }
    catch { throw new SpawnixError("Spawnix could not be reached."); }
    const answer = await res.json().catch(() => ({}));
    if (!res.ok) throw new SpawnixError(answer.message || `Spawnix answered with status ${res.status}.`, res.status);
    return answer;
  }
  /** Limits of the account and its last 30 runs. */
  list() { return this.#call(""); }
  /** Starts a run. repo is the address of a public GitHub repository, and is optional. */
  start({ task, repo }) { return this.#call("", "POST", { task, repo }); }
  /** One run, with its steps. */
  get(id) { return this.#call("/" + encodeURIComponent(id)); }
  stop(id) { return this.#call(`/${encodeURIComponent(id)}/stop`, "POST"); }
  delete(id) { return this.#call("/" + encodeURIComponent(id), "DELETE"); }
  /** Waits until the run is over. onStep is called once for each new step. */
  async wait(id, { onStep, every = 3000 } = {}) {
    for (let seen = 0, lost = 0; ;) {
      let run;
      try { run = await this.get(id); lost = 0; }
      catch (e) { if ((e.status && e.status < 500) || ++lost > 10) throw e; await sleep(every * 2); continue; }
      for (; seen < run.steps.length; seen++) onStep?.(run.steps[seen]);
      if (isOver(run)) return run;
      await sleep(every);
    }
  }
}

/* command line */
const HELP = `Spawnix ${VERSION}

  spawnix login                       store an API key on this computer
  spawnix logout                      remove it
  spawnix run "task" [--repo URL]     start a run and follow it
  spawnix ls                          your last runs
  spawnix show ID                     one run with its steps
  spawnix stop ID                     stop a run
  spawnix rm ID                       delete a run
  spawnix limits                      what is left today

  --detach    with run: print the ID and return at once
  --json      print the answer as JSON

Make a key at https://spawnix.io/console. SPAWNIX_API_KEY is used before a stored key.`;
const NAME = { starting: "starting", running: "working", done: "finished", limit: "stopped at the spend limit", stopped: "stopped", failed: "failed", refused: "declined" };
const folder = join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "spawnix"), file = join(folder, "key");
const money = c => c === null || c === undefined ? "" : "$" + (c / 100).toFixed(2);
const say = s => process.stdout.write(s + "\n");
const step = s => say(s.t === "cmd" ? "$ " + s.s : s.t === "text" ? "\n" + s.s + "\n" : s.s);

function ask(question) {
  if (!process.stdin.isTTY) return new Promise(r => { let s = ""; process.stdin.on("data", d => s += d).on("end", () => r(s.trim())); });
  process.stderr.write(question);
  const rl = createInterface({ input: process.stdin, output: new Writable({ write: (a, b, c) => c() }), terminal: true });
  return new Promise(r => { rl.question("", a => { rl.close(); process.stderr.write("\n"); r(a.trim()); }); rl.on("SIGINT", () => process.exit(130)); });
}

async function cli(argv) {
  const flags = { json: false, detach: false, repo: undefined }, words = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json" || a === "--detach") flags[a.slice(2)] = true;
    else if (a === "--repo") flags.repo = argv[++i];
    else if (a === "-h" || a === "--help") words.unshift("help");
    else if (a === "-v" || a === "--version") words.unshift("version");
    else if (a.startsWith("-")) throw new SpawnixError(`Unknown option ${a}. Try: spawnix help`, 400);
    else words.push(a);
  }
  const [command = "help", ...rest] = words;
  if (command === "help") return say(HELP);
  if (command === "version") return say(VERSION);
  if (command === "logout") { await rm(file, { force: true }); return say("The key was removed from this computer. Revoke it in the console if you no longer need it."); }
  if (command === "login") {
    const apiKey = await ask("Paste your API key: "); const { left, perDay } = await new Spawnix({ apiKey }).list();
    await mkdir(folder, { recursive: true, mode: 0o700 }); await writeFile(file, apiKey + "\n", { mode: 0o600 }); await chmod(file, 0o600);
    return say(`Signed in. ${left} of ${perDay} runs left today.`);
  }
  if (!["run", "ls", "show", "stop", "rm", "limits"].includes(command)) throw new SpawnixError(`Unknown command ${command}. Try: spawnix help`, 400);
  const client = new Spawnix({ apiKey: process.env.SPAWNIX_API_KEY || (await readFile(file, "utf8").catch(() => "")).trim() });
  const print = (data, text) => flags.json ? say(JSON.stringify(data, null, 2)) : text();
  if (command === "ls" || command === "limits") {
    const a = await client.list();
    if (command === "limits") { const { runs, ...limits } = a; return print(limits, () => say(`${a.left} of ${a.perDay} runs left today. Each stops at ${money(a.capCents)}.`)); }
    return print(a.runs, () => a.runs.length ? a.runs.forEach(r => say([r.id, r.at.slice(0, 16).replace("T", " ") + " UTC", (NAME[r.state] || r.state).padEnd(10), money(r.cost).padStart(6), r.task.replace(/\s+/g, " ").slice(0, 60)].join("  "))) : say("No runs yet."));
  }
  if (!rest.length) throw new SpawnixError(command === "run" ? 'Describe the task: spawnix run "Fix the failing test"' : `Give the ID of a run: spawnix ${command} ID`, 400);
  if (command === "stop") { const a = await client.stop(rest[0]); return print(a, () => say(a.message)); }
  if (command === "rm") { const a = await client.delete(rest[0]); return print(a, () => say(a.message)); }
  if (command === "show") { const r = await client.get(rest[0]); return print(r, () => { r.steps.forEach(step); say(`${r.id} ${NAME[r.state] || r.state} ${money(r.cost)}`); }); }
  const started = await client.start({ task: rest.join(" "), repo: flags.repo });
  if (flags.detach) return print(started, () => say(started.id));
  if (!flags.json) process.stderr.write(`${started.id} started. Ctrl+C leaves it running.\n`);
  const run = await client.wait(started.id, { onStep: flags.json ? undefined : step });
  print(run, () => say(`${run.id} ${NAME[run.state] || run.state} ${money(run.cost)}`));
  if (run.state !== "done") process.exitCode = 1;
}

let direct = false; try { direct = import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href; } catch { /* no script, for example node -e */ }
if (direct) cli(process.argv.slice(2)).catch(e => {
  if (!(e instanceof SpawnixError)) throw e;
  process.stderr.write(e.message + "\n"); process.exitCode = { 400: 2, 401: 3, 429: 4 }[e.status] || 1;
});
