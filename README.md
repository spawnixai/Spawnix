<p align="center">
  <img src="docs/media/hero.gif" width="100%" alt="The Spawnix beetle, built from cubes, sending small copies of itself across a grid">
</p>

<p align="center">
  <a href="https://spawnix.io"><b>spawnix.io</b></a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#quickstart">Quickstart</a> ·
  <a href="#command-line">CLI</a> ·
  <a href="#sdks">SDKs</a> ·
  <a href="#http-api">API</a> ·
  <a href="#pricing">Pricing</a> ·
  <a href="#run-the-website">Run the website</a> ·
  <a href="https://x.com/spawnixagent">@spawnixagent</a>
</p>

Spawnix is a sandbox platform for AI agents. You describe a machine and give a command that proves it works. Spawnix builds the machine, runs your command and stores the result only if it passes. After that, every agent starts from its own copy.

An agent's result only counts if the machine under it worked. So the machine is checked first, and each failure is reported with its owner.

> **Open now:** [agent runs](https://spawnix.io/run), the [console](https://spawnix.io/console), the HTTP API, the command line program and the JavaScript and Python clients. See [Use it today](#use-it-today).
>
> **Coming soon:** snapshots, forks and sandboxes that you drive yourself. The sections from [How it works](#how-it-works) to [Exit codes and errors](#exit-codes-and-errors) describe how they will work.

## Contents

- [Use it today](#use-it-today)
- [What it is for](#what-it-is-for)
- [How it works](#how-it-works)
- [Snapshots and forks](#snapshots-and-forks)
- [Quickstart](#quickstart)
- [The validity report](#the-validity-report)
- [Network and secrets](#network-and-secrets)
- [Pause and resume](#pause-and-resume)
- [Security](#security)
- [Pricing](#pricing)
- [Command line](#command-line)
- [SDKs](#sdks)
- [HTTP API](#http-api)
- [CI runners](#ci-runners)
- [Pods](#pods)
- [What will be measured](#what-will-be-measured)
- [Limits](#limits)
- [Exit codes and errors](#exit-codes-and-errors)
- [Run the website](#run-the-website)
- [Rebuild the animations](#rebuild-the-animations)
- [Roadmap](#roadmap)
- [Questions](#questions)

## Use it today

Give an agent a task. It works in its own Linux sandbox, and you can read every command and its output.

**In the browser.** Open [spawnix.io/run](https://spawnix.io/run), sign in with a wallet and describe a task. You can name a public GitHub repository.

**In the terminal.** Make an API key in the [console](https://spawnix.io/console), then:

```bash
curl -fsSLO https://spawnix.io/spawnix.mjs
node spawnix.mjs login
node spawnix.mjs run "Find out why the date tests fail and fix them" --repo https://github.com/you/repo
```

The program is one file without dependencies and needs Node.js 20 or newer. The same file is the JavaScript client:

```js
import { Spawnix } from "./spawnix.mjs";

const client = new Spawnix(); // reads SPAWNIX_API_KEY
const run = await client.start({ task: "Write a script that prints the first ten primes and run it" });
const done = await client.wait(run.id, { onStep: s => console.log(s.s) });
console.log(done.state, done.cost);
```

For Python 3.9 or newer, download [`spawnix.py`](https://spawnix.io/spawnix.py):

```python
from spawnix import Spawnix

client = Spawnix()  # reads SPAWNIX_API_KEY
run = client.start("Write a script that prints the first ten primes and run it")
print(client.wait(run["id"])["state"])
```

An account can start two runs a day, and each run stops at $0.50. Runs are free today. The [documentation](https://spawnix.io/docs) has all commands, routes and [limits](https://spawnix.io/docs/limits).

## What it is for

| Use | What Spawnix does |
| --- | --- |
| Coding agents | Gives Claude Code, Codex or OpenCode a private copy of your repo with the build already done |
| Background agents | Keeps the machine while the agent waits, and stops the clock |
| Code review | Runs each pull request instead of only reading it |
| Agentic CI and CI runners | Takes GitHub Actions and GitLab jobs after a one-line label change |
| Code interpreters | Gives each user of your product a separate machine |
| Evals and SWE-bench | Starts every task from the same bytes and keeps machine failures out of the score |
| RL environments | Forks many episodes from one prepared state |
| AI pentest agents | Holds untrusted work behind a network list |

It is not the best fit for everything. One trusted script runs well in a container on your own machine, and a heavy job that never sleeps is usually cheaper on a reserved virtual machine.

## How it works

<img src="docs/media/pipeline.gif" width="100%" alt="A project moves through setup, verify and snapshot, then becomes many copies and a report">

1. **Project.** Your repo, at one commit.
2. **Setup.** Your own commands install the packages and warm the caches.
3. **Verify.** Your own test must exit with zero. If it does not, nothing is stored.
4. **Snapshot.** Files, packages, memory and running processes are stored under a hash of their contents.
5. **Copies.** Every agent gets a fork of that snapshot.
6. **Report.** At the end you see what failed, and whether it was your command or the machine.

```mermaid
flowchart LR
    A[Image + repo at a commit] --> B[Setup commands]
    B --> C{Verify command}
    C -- exits with zero --> D[(Snapshot, named by hash)]
    C -- anything else --> X[Nothing stored, exit code 6]
    D --> Q{Quote under the cap?}
    Q -- yes --> F[One fork for each agent]
    Q -- no --> Y[Nothing starts, exit code 5]
    F --> R[Validity report]
```

## Snapshots and forks

<img src="docs/media/fork.gif" width="100%" alt="One snapshot block sends out 200 copies, and each copy grows a small part of its own">

A fork shares everything the snapshot already holds and writes down only what it changes. Two hundred agents can start from the same state, and none of them sees another.

```bash
spawnix snapshot create \
  --image node:22 \
  --setup "git clone https://github.com/you/repo /work/repo && git -C /work/repo checkout <sha>" \
  --setup "cd /work/repo && npm ci" \
  --verify "cd /work/repo && npm test" \
  --tier small --alias my-app --wait
```

- The same hash always gives the same bytes, until you delete the snapshot.
- An alias such as `my-app` points to one hash and moves when you build again. Use the hash when a result has to be repeatable.
- Pin the image and the commit. Two builds of an unpinned recipe can differ.
- Changes made in a fork are thrown away when it ends, unless you save them.

## Quickstart

Coming soon. For what works now, see [Use it today](#use-it-today).

**1. Sign in and check the setup**

```bash
spawnix signup
spawnix doctor
```

**2. Build a snapshot** with the command in the section above.

**3. Ask for the price.** The quote assumes that every sandbox runs to its timeout, so the bill can be lower and never higher.

```bash
spawnix run quote --snapshot my-app --count 20 --timeout 15m
# 20 x small (2 vCPU, 4 GiB), 15 minutes each
# max cost $0.78
```

**4. Fork and run.** One command makes the copies, runs your command in each and prints the report.

```bash
spawnix run --snapshot my-app --count 20 --cap 1 \
  -- sh -c "cd /work/repo && npm test"
```

**5. Open what failed**

```bash
spawnix run report <run_id> --sandboxes failed
spawnix run open <run_id> --sandbox <sandbox_id>
```

## The validity report

<img src="docs/media/report.gif" width="100%" alt="A field of 1,000 runs. 41 rise in amber as task failures and 3 in white as environment failures">

A task failure means that your command exited with an error. An environment failure means that the machine broke. The second kind is ours: it stays out of your result and is not billed.

```text
run    run_example        snapshot  my-app
count  1000
environments
  verified              1000 / 1000
  environment failures     3   <- ours
  task failures           41   <- yours
cost
  quoted              $39.00 max
  billed              $11.70
failed sandboxes kept for 7 days
```

The numbers in this example are invented to show the format.

## Network and secrets

<img src="docs/media/network.gif" width="100%" alt="Requests to two listed hosts pass through the allow-list. Requests to an unknown host stop at the wall">

| Rule | What the sandbox can reach | Good for |
| --- | --- | --- |
| Open | Any public host | Code you trust |
| List | Only the hosts you name | Coding agents and customer code |
| Off | Nothing | Graders and untrusted samples |

```bash
spawnix sandbox create --snapshot my-app \
  --allow github.com,registry.npmjs.org --cap 1
```

A connection to any other host is refused and logged with the code `egress_denied`. No rule lets one sandbox reach another.

**Secrets stay outside.** Bind a secret to a host and it is added to a request on its way out. The code in the sandbox can use the service, and it finds no key when it looks for one.

```bash
spawnix secret set GITHUB_TOKEN < token.txt
spawnix secret bind GITHUB_TOKEN --host api.github.com --no-raw
```

What this does not cover:

- An agent that may call a service can still misuse it. Give the key as few rights as the task needs.
- Data can leave through any host on the list. Keep the list short.
- A binding covers one host. A redirect to another host does not carry the secret along.

## Pause and resume

<img src="docs/media/pause.gif" width="100%" alt="A sandbox works for eight hours, sleeps at night and continues the next day. The cost rises only while it is awake">

An idle sandbox can sleep with its memory and files in place. It is not billed while it sleeps, and it continues where it stopped. A paused sandbox is kept for 30 days, and resuming starts the count again.

```bash
spawnix sandbox pause <sandbox_id>
spawnix sandbox resume <sandbox_id>
```

Add `--idle-pause 5m` to have it happen without asking. The animation shows a Medium sandbox at $0.432 an hour: 16 hours awake in two days cost $6.91.

## Security

<img src="docs/media/security.gif" width="100%" alt="A glass box turns to show six promises, one on each face, with a sandbox inside">

| | Promise | What it means |
| --- | --- | --- |
| 01 | Closed to everyone | No sandbox can see, reach or address another, yours or a stranger's |
| 02 | Tested before it opens | Escape tests and tests between accounts come before these sandboxes open |
| 03 | Network on your terms | Open, off, or a list of domains, with refused connections logged |
| 04 | Keys kept outside | With `--no-raw`, a bound secret never enters the sandbox |
| 05 | Clean snapshots | Saving a sandbox that was given a secret needs `--force` |
| 06 | Code that stays yours | Encrypted at rest and never used for training |

Found a weakness? Please report it in private first. [SECURITY.md](SECURITY.md) says how.

## Pricing

<img src="docs/media/sizes.gif" width="100%" alt="Six columns show the sandbox sizes from Micro to Large+ with the price of one hour">

Two planned rates, billed by the second: **$0.048 for a vCPU-hour** and **$0.015 for a GiB-hour**. No plan and no minimum. We confirm the rates before billing starts.

| Size | vCPU | Memory | An hour | Always on, 730 h |
| --- | ---: | ---: | ---: | ---: |
| Micro | 1 | 1 GiB | $0.063 | $46 |
| Small | 2 | 4 GiB | $0.156 | $114 |
| Compact | 2 | 8 GiB | $0.216 | $158 |
| Medium | 4 | 16 GiB | $0.432 | $315 |
| Large | 8 | 16 GiB | $0.624 | $456 |
| Large+ | 8 | 24 GiB | $0.744 | $543 |

| Situation | Billed |
| --- | --- |
| The sandbox is awake | Yes |
| The sandbox is paused | No |
| Your command failed | Yes |
| The environment failed | No, or credited |
| A cap refused the run | No |

Some jobs, worked out:

| Job | Size | Time | Total |
| --- | --- | --- | ---: |
| Twenty test runs of a pull request | Small | 15 minutes each | $0.78 |
| One background agent on a workday | Medium | 8 hours awake | $3.46 |
| A benchmark with 1,000 tasks | Medium | 20 minutes each | $144.00 |
| A code interpreter for 500 users | Small | 2 awake hours each in a month | $156.00 |

**Three places for a limit.** A run quoted above its cap does not start. A sandbox that reaches its cap pauses and keeps its files. A project limit refuses new work and pauses what is running.

## Command line

The program prints text on a terminal and JSON everywhere else, so an agent can pipe it without extra flags.

| Command | What it does |
| --- | --- |
| `spawnix signup` / `login` | Create an account, or sign in on this machine |
| `spawnix me` | Your limits and spend |
| `spawnix doctor` | Check the setup and say how to fix it |
| `spawnix snapshot create` | Build, run setup, run verify, store if it passes |
| `spawnix snapshot list` / `show` / `delete` | Look at snapshots, or remove one for good |
| `spawnix run quote` | The most a run can cost |
| `spawnix run` | Fork, run a command in each copy, print the report |
| `spawnix run report` / `open` | The report again, or a failed sandbox where it stopped |
| `spawnix sandbox create` | Start one sandbox and keep it |
| `spawnix exec` | Run a command in it |
| `spawnix sandbox pause` / `resume` | Stop the clock, then continue |
| `spawnix files put` / `get` | Copy files in and out |
| `spawnix port open` | Get a URL for a port |
| `spawnix agent start` | Start a coding agent on a task |
| `spawnix secret set` / `bind` / `list` | Store a value, allow it for one host, list the names |

<details>
<summary>Global flags</summary>

| Flag | What it does |
| --- | --- |
| `--json` | JSON output, also on a terminal |
| `--text` | Text output, also in a pipe |
| `--api-key K` | Use this key once. Other users on the machine can see it, so prefer `SPAWNIX_API_KEY` |
| `--project P` | Bill and scope the command to a project |
| `--quiet` | Results only |

</details>

## SDKs

**TypeScript**, for Node.js 20 or newer.

```ts
import { SpawnixClient } from "@spawnix/sdk";

const client = new SpawnixClient(); // reads SPAWNIX_API_KEY

const run = await client.runs.start({
  snapshot: "my-app", count: 20, spendCap: 1,
  exec: { sh: "cd /work/repo && npm test" },
});

const report = await client.runs.wait(run.id);
console.log(report.totals.envFailed);  // ours
console.log(report.totals.taskFailed); // yours
```

**Python** 3.9 or newer, sync and async.

```python
from spawnix import Sandbox

with Sandbox.create("my-app", spend_cap=1) as sb:
    sb.files.write("/tmp/fix.diff", patch)
    r = sb.commands.run("cd /work/repo && git apply /tmp/fix.diff && pytest -q")
    print(r.exit_code, r.stdout)
```

The documentation has guides for the Claude Agent SDK, Claude Code and Codex, the OpenAI Agents SDK, LangChain, the Vercel AI SDK, Google ADK, Strands, MCP, Inspect, Harbor and GitHub Actions.

## HTTP API

The CLI and both SDKs use these routes, so whatever they do you can do over HTTP.

```bash
curl -s $SPAWNIX_API_URL/v1/runs \
  -H "Authorization: Bearer $SPAWNIX_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"snapshot":"spawnix/base","count":2,"spend_cap":1,"exec":{"sh":"echo hi"}}'
```

<details>
<summary>All routes</summary>

| Route | Use |
| --- | --- |
| `POST /v1/snapshots` | Start a build |
| `GET /v1/snapshots/:id` | State, hash and build log |
| `DELETE /v1/snapshots/:id` | Delete it |
| `POST /v1/runs/quote` | Price a run |
| `POST /v1/runs` | Start a run |
| `GET /v1/runs/:id/report` | The validity report |
| `POST /v1/runs/:id/cancel` | Stop what is left |
| `POST /v1/sandboxes` | Create one |
| `GET /v1/sandboxes?label=k:v` | Find by label |
| `POST /v1/sandboxes/:id/exec` | Run a command, streamed if you ask |
| `POST /v1/sandboxes/:id/pause` | Pause |
| `POST /v1/sandboxes/:id/resume` | Resume |
| `PUT /v1/sandboxes/:id/files` | Write a file |
| `GET /v1/sandboxes/:id/files` | Read a file |
| `PUT /v1/secrets/:name` | Store or replace |
| `POST /v1/secrets/:name/bindings` | Bind to a host |
| `POST /v1/keys` | Create a key |
| `DELETE /v1/keys/:id` | Revoke a key |

Send an `Idempotency-Key` when you create something. A repeated request then starts nothing twice and bills nothing twice.

</details>

## CI runners

Change the label and leave the steps as they are. Each job gets a new sandbox, and the sandbox ends with the job.

```yaml
jobs:
  test:
    runs-on: spawnix-4cpu-16gb
    steps:
      - uses: actions/checkout@v4
      - run: npm ci && npm test
```

## Pods

A pod runs your own private code next to a sandbox. The agent can call it and cannot read it. Use it for a grader, a private test set, or a proxy with credentials.

```bash
spawnix pod create --image ghcr.io/you/grader:1.4 \
  --beside <sandbox_id> --expose 8080 --cap 1
```

From inside the sandbox:

```bash
curl http://pod.internal:8080/score -d @answer.json
```

## What will be measured

There are no speed figures yet. Each result will be published with its date, the method and the raw data.

| Measurement | The clock starts when | The clock stops when |
| --- | --- | --- |
| Sandbox ready | The request is sent | The first command has answered |
| 100 sandboxes together | The first request is sent | 95 of them have answered |
| Wake after a pause | The resume request is sent | A database inside answers a query |
| One agent step | A file is changed | The type-check has finished |
| One CI job | The job is picked up | The last step has finished |
| 20 copies of one workspace | The fork request is sent | All 20 accept a command |

## Limits

| Limit | New account | How to raise it |
| --- | --- | --- |
| Sandboxes at once | 20 | Ask |
| Largest size | 8 vCPU, 24 GiB | Ask |
| Longest session | 8 hours awake | Ask |
| Paused sandbox kept | 30 days | Resuming starts the count again |
| Failed sandbox kept | 7 days | Delete it sooner if you like |
| Data sent out | 100 GB a month | Ask |

## Exit codes and errors

<details>
<summary>Exit codes</summary>

| Exit | Meaning | Billing |
| ---: | --- | --- |
| 0 | Success | Billed |
| 1 | Our own failure | Not billed |
| 2 | A flag or argument is wrong | Not billed |
| 3 | The environment failed, not your command | Credited |
| 4 | Your command failed | Billed |
| 5 | Refused by a cap or a limit. Nothing started | Not billed |
| 6 | The snapshot is not verified | Build time only |
| 7 | Not signed in, or no right to do this | Not billed |
| 8 | No such snapshot, run or sandbox | Not billed |
| 9 | The API could not be reached | Not billed |
| 10 | Too many requests | Not billed |
| 11 | A wait ended. Nothing was stopped | No change |
| 12 | Part of the run did not finish | What ran |
| 130 | You interrupted it | What ran |

</details>

<details>
<summary>Error codes</summary>

| Code | Fix |
| --- | --- |
| `cap_exceeded` | Raise `--cap`, or lower `--count` or `--timeout` |
| `verify_failed` | Read the build log. The verify command did not exit with zero |
| `snapshot_not_found` | Check the alias with `spawnix snapshot list` |
| `concurrency_limit` | Wait, or ask for a higher limit |
| `egress_denied` | Add the host to `--allow` |
| `env_lost` | Run it again. This one was ours |

```json
{
  "error": {
    "code": "cap_exceeded",
    "message": "Quoted 1.66 is over the cap of 0.50.",
    "fix": "Raise spend_cap or lower count.",
    "retryable": false,
    "request_id": "req_example"
  }
}
```

</details>

## Run the website

The site is plain HTML, CSS and JavaScript with no framework. The build needs only Node.js 20 or newer.

<img src="docs/media/site-home.gif" width="100%" alt="The home page: the 3D beetle, the steps of a run, the diamond and the security cube">

| Pricing | Documentation |
| --- | --- |
| <img src="docs/media/site-pricing.png" alt="Pricing page with the calculator"> | <img src="docs/media/site-docs.png" alt="Quickstart page of the documentation"> |
| **How it works** | **Console, example data** |
| <img src="docs/media/site-product.png" alt="Product page with the six steps"> | <img src="docs/media/site-console.png" alt="Console with one example run"> |

```bash
npm install
npm run dev
```

This builds the site, serves it on `http://localhost:4173` and builds again when a file in `src/` changes.

| Script | What it does |
| --- | --- |
| `npm run dev` | Local server that follows your changes |
| `npm run build` | Writes the static site to `dist/` |
| `npm run check` | Builds, then checks every internal link, asset and anchor |
| `npm run preview` | The site and the form server together, as they run on Cloudflare. |
| `npm test` | Starts the Worker locally and tests the forms, the runs, the keys and the clients |
| `npm run deploy` | Builds and deploys to Cloudflare |
| `npm run media` | Renders the animations of this README, the link picture and the icons |

| Variable | Used for |
| --- | --- |
| `BASE_PATH` | Serve from a sub-folder, for example `/spawnix` |
| `SITE_URL` | Public address for the sitemap, canonical links and link pictures. Replaces the one in `site.config.json` |
| `FORM_URL` | Endpoint that receives the forms as JSON. The default is `/api/forms`, served by the Worker |

**Deploy.** The site runs as a Cloudflare Worker with static files. Connect this repository to a Worker named `spawnix`, with `npm run build` as the build command and `npx wrangler deploy` as the deploy command. Every push to `main` then goes online.

**Forms.** Messages from the forms are stored in the Worker's own database and can be read at `/inbox`. Add a secret named `INBOX_PASSWORD` to the Worker to open that page. The browser asks for a user name too, and any name works. The inbox can be saved as a CSV file.

**Agent runs.** On [`/run`](https://spawnix.io/run) a visitor signs in with a wallet, describes a task and names a public repository. Claude then does the task in a Linux sandbox hosted by Anthropic ([Managed Agents](https://platform.claude.com/docs/en/managed-agents/overview)), and the page shows each command and its output. The page is closed until the Worker has a secret named `ANTHROPIC_API_KEY`. The limits are in `wrangler.jsonc`:

| Setting | Value | Meaning |
| --- | --- | --- |
| `RUNS_PER_ACCOUNT` | 2 | Runs for one account in a UTC day |
| `RUNS_PER_DAY` | 6 | Runs for everybody together in a UTC day |
| `RUN_CAP_CENTS` | 50 | A run is stopped at this list cost, in US cents. The request that crosses it still completes |

The runs use Anthropic's sandboxes, not the Spawnix snapshots described above, which are still in development.

**Wallets.** The Connect wallet button uses [Privy](https://privy.io). Its public app ID is `privyAppId` in `site.config.json`; leave it empty to build the site without the button. The wallet code is loaded when a visitor presses the button.

```text
src/
  partials.html      header, menus, footer and the access dialog
  pages/             one file for each of the 70 pages, the path is the URL
  styles.css         all styles
  app.js             page behaviour: WebGL beetle, diamond, cube, calculator, console
  wallet.js          connect wallet, with Privy
  background.js      the grid with walking beetles behind every page
  fonts/             Host Grotesk, Geist, Martian Mono, Doto
  public/            files copied as they are
scripts/
  build.mjs          src/ to dist/
  serve.mjs          local server
  check.mjs          link and asset check
  media/             3D scenes of this README
worker/
  index.js           receives the forms and shows the inbox
  runs.js            agent runs
  *.test.mjs         tests for both
site.config.json     public address and Privy app ID
wrangler.jsonc       Cloudflare settings
docs/media/          rendered animations and screenshots
```

Each page starts with one line of settings, followed by its HTML:

```html
<!-- {"title": "Pricing, Spawnix", "nav": "price"} -->
```

## Rebuild the animations

The animations above are real 3D scenes, written with Three.js in [`scripts/media/scenes`](scripts/media/scenes). Every scene is a function of its position in the loop, so frames are rendered one at a time and the last one meets the first. You need `ffmpeg` and Playwright with Chromium.

```bash
npm install
```

```bash
npm run media
```

```bash
node scripts/media/render.mjs hero fork
```

The last command renders only the scenes you name. Add `--still` for four test frames in `.media-frames/`.

## Roadmap

**Here now**

- [x] Agent runs in their own sandbox
- [x] Console with runs, costs and API keys
- [x] HTTP API, command line program, JavaScript and Python clients

**Coming next**

- [ ] Snapshots and forks
- [ ] Network lists and bound secrets
- [ ] Caps, quotes and reports

**Later**

- [ ] Measured speeds, dated and with the method
- [ ] Stable framework adapters
- [ ] Dedicated capacity

We do not give dates until we can keep them.

## Questions

<details>
<summary>Can I install it today?</summary>

There is nothing to install. The command line program and the clients are single files on spawnix.io, see [Use it today](#use-it-today). They are not on npm or PyPI, so do not install a package that uses the Spawnix name.

</details>

<details>
<summary>Why is a fork faster than a new machine?</summary>

The snapshot already holds the installed packages, the warm caches and the running processes. A fork shares them and copies only what changes.

</details>

<details>
<summary>Why not run Docker on my own servers?</summary>

For a few trusted jobs, do that. It gets harder with code you did not review, hundreds of jobs at once, pausing, and a bill for each user.

</details>

<details>
<summary>Is Spawnix an eval platform?</summary>

No. It has no datasets, graders or leaderboards. It runs the environments under the ones you use.

</details>

<details>
<summary>Is it tied to one model provider?</summary>

No. Bring any model and any agent.

</details>

## Contributing

Corrections to the site and the documentation are welcome. Run `npm run check` before you open a pull request.

The typefaces are free under the SIL Open Font License. The Spawnix name and logo belong to Spawnix.
